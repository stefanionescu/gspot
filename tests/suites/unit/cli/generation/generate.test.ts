import ts from 'typescript';
import * as prettier from 'prettier';
import { parse as parseIni } from 'ini';
import type { Options } from 'prettier';
import { createFileTree } from 'testdirs';
import { parse as parseYaml } from 'yaml';
import { test, spyOn, expect } from 'bun:test';
import { join, extname, basename } from 'node:path';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { openSession } from '#cli/engine/session.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { rm, readFile, writeFile } from 'node:fs/promises';
import { readConfigurations } from '#cli/manifests/read.ts';
import { LEVELS, GSPOT_PATHS } from '#cli/config/manifests.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { type ParseError, parse as parseJsonc } from 'jsonc-parser';
import { SWIFT_VALUE_SOURCE } from '#tests/config/setup/languages.ts';
import { stringify, parse as parseToml } from '@decimalturn/toml-patch';
import { hasGeneratedHeader } from '#cli/repository/files/ownership.ts';
import { spawnBlockingCommand } from '#tests/setup/system/processes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { linkInstalledModules } from '#tests/setup/sandboxes/node-modules.ts';
import { getRuleFilePath, getManifestTarget } from '#tests/setup/cli/generated-files.ts';
import { PROJECT_FILES, CONFIG_FORMATS, UNPARSED_CONFIGS } from '#tests/config/generation/configs.ts';

function parseJson(text: string, path: string): void {
    const errors: ParseError[] = [];
    parseJsonc(text, errors, { allowTrailingComma: true });
    if (errors.length > 0) throw new Error(`${path}: JSON error at offset ${String((errors[0] as ParseError).offset)}`);
}

function parseModule(text: string, path: string): void {
    const result = ts.transpileModule(text, { reportDiagnostics: true, fileName: path });
    const errors = (result.diagnostics ?? []).map((message) =>
        ts.flattenDiagnosticMessageText(message.messageText, '\n'),
    );
    if (errors.length > 0) throw new Error(`${path}: ${errors.join('; ')}`);
}

function parseSectionFile(text: string, path: string): void {
    // ini accepts an unfinished section as a boolean key.
    if (text.split(/\r?\n/u).some((line) => line.trimStart().startsWith('[') && !line.includes(']')))
        throw new Error(`${path}: incomplete INI section.`);
    parseIni(text);
}

function parseConfig(text: string, path: string): void {
    const extension = extname(path);
    if ((extension === '.json' && basename(path) !== 'pyrightconfig.json') || extension === '.webmanifest') {
        JSON.parse(text);
        return;
    }
    if (extension === '.yml' || extension === '.yaml') {
        parseYaml(text);
        return;
    }
    const parsers: Record<string, (text: string, path: string) => void> = {
        coveragerc: parseSectionFile,
        '.cfg': parseSectionFile,
        '.ini': parseSectionFile,
        '.jsonc': parseJson,
        'pyrightconfig.json': parseJson,
        '.toml': (source) => {
            parseToml(source);
        },
        '.mjs': (text, path) => {
            const result = spawnBlockingCommand(['node', '--input-type=module', '--check'], {
                cwd: process.cwd(),
                stdin: text,
            });
            if (result.code !== 0) throw new Error(`${path}: ${result.stderr}`);
        },
        '.cjs': parseModule,
        '.js': parseModule,
        '.ts': parseModule,
    };

    const parser = parsers[basename(path)] ?? parsers[extension];
    if (parser === undefined) throw new Error(`${path}: no generated-file parser is declared.`);
    parser(text, path);
}

test.each(CONFIG_FORMATS.flatMap(({ paths, valid, broken }) => paths.map((path) => ({ path, valid, broken }))))(
    'the parser for $path accepts valid syntax and rejects malformed input',
    ({ path, valid, broken }) => {
        expect(() => {
            parseConfig(valid, path);
        }).not.toThrow();
        expect(() => {
            parseConfig(broken, path);
        }).toThrow();
    },
);

test.each(['ios app', 'web [old]'])(
    'generated attributes mark the generated files of the scope folder %p',
    async (scope) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([], { scopes: [{ path: scope, configurations: ['swift'] }] }),
            [`${scope}/Value.swift`]: SWIFT_VALUE_SOURCE,
        });
        const generated = buildGeneratedFiles(await openSession(sandbox.path));
        const attributes = generated.blocks.find(({ path }) => path === '.gitattributes')!;
        await writeFile(join(sandbox.path, '.gitattributes'), `${attributes.body}\n`);
        const pointer = `${scope}/.swiftlint.yml`;
        const checked = spawnBlockingCommand(['git', 'check-attr', 'linguist-generated', '--', pointer], {
            cwd: sandbox.path,
            env: {},
        });
        expect(checked.stdout).toBe(`${pointer}: linguist-generated: set\n`);
    },
);

test('generated attributes keep LF through an autocrlf checkout', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true }),
        '.gitattributes': '*.txt text\n',
    });

    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const path = getRuleFilePath('agents', 'WORKING.md');
    const bytes = await readFile(join(sandbox.path, path));
    runGitStep(sandbox.path, ['add', '--', '.gitattributes', path]);
    await rm(join(sandbox.path, path));
    const checked = spawnBlockingCommand(['git', '-c', 'core.autocrlf=true', 'checkout-index', '--force', '--', path], {
        cwd: sandbox.path,
        env: {},
    });
    expect(checked.code, checked.stderr).toBe(0);
    const checkedBytes = await readFile(join(sandbox.path, path));
    expect(checkedBytes).toStrictEqual(bytes);
});

test.each([...LEVELS])(
    'every shipped configuration together at level %s generates each sourced config once, in files that parse and that carry the header outside .gspot',
    async (level) => {
        const configurations = readConfigurations().values().toArray();
        const names = configurations.filter((configuration) => !configuration.always_selected).map(({ name }) => name);
        await using sandbox = await createGitSandbox({
            ...PROJECT_FILES,
            'gspot.toml': buildSandboxSettings(names, {
                level,
                rules: true,
                tables: '[hooks]\nenabled = true\n\n[ci]\nenabled = true\n\n[openapi]\ndocument = "openapi.yaml"\n',
                scopes: [{ path: 'app', configurations: names }],
            }),
            'app/package.json': '{"private":true}',
            'app/style.css': 'a { color: red; }\n',
        });
        await linkInstalledModules(join(sandbox.path, 'node_modules'));
        const generated = buildGeneratedFiles(await openSession(sandbox.path));
        const paths = [...generated.files, ...generated.blocks, ...generated.managedKeys].map(({ path }) =>
            path.normalize('NFC').toLowerCase(),
        );
        const sourced = configurations.flatMap(({ configs }) =>
            configs.filter(({ source }) => source !== undefined).map(({ path }) => path.normalize('NFC').toLowerCase()),
        );
        expect(sourced.length).toBeGreaterThan(0);
        expect(paths.length).toBeGreaterThan(0);
        // Below level all, the config of a check that is off is not written.
        expect(level === 'all' ? sourced.filter((target) => !paths.includes(target)) : []).toStrictEqual([]);
        expect(paths.filter((path, index) => paths.indexOf(path) !== index)).toStrictEqual([]);
        const outside = generated.files.filter(({ path }) => !path.startsWith(`${GSPOT_FOLDER}/`));
        expect(outside.filter(({ content }) => !hasGeneratedHeader(content)).map(({ path }) => path)).toStrictEqual([]);
        const configs = generated.files.filter(
            ({ path }) => !path.startsWith(`${GSPOT_FOLDER}/`) || path.startsWith(`${GSPOT_PATHS.configurations}/`),
        );
        expect(configs.length).toBeGreaterThan(0);
        const failures: Array<{ path: string; error: string }> = [];
        for (const file of configs) {
            if (new Set<string>(UNPARSED_CONFIGS).has(basename(file.path))) continue;
            try {
                parseConfig(file.content, file.path);
            } catch (error) {
                failures.push({ path: file.path, error: String(error) });
            }
        }
        expect(failures).toStrictEqual([]);
    },
);

test('generated scope settings stay identical across process collations', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript', 'commits'], {
            scopes: [
                { path: 'yam', configurations: ['javascript'] },
                { path: 'jam', configurations: ['javascript'] },
            ],
        }),
        'yam/package.json': '{"private":true}',
        'jam/package.json': '{"private":true}',
    });
    const expected = buildGeneratedFiles(await openSession(sandbox.path));
    using _collation = spyOn(String.prototype, 'localeCompare').mockImplementation(() => {
        throw new Error('Generated text must not depend on process collation.');
    });
    const session = await openSession(sandbox.path);
    expect(session.scopes.map(({ path }) => path)).toStrictEqual(['', 'jam', 'yam']);
    expect(buildGeneratedFiles(session)).toStrictEqual(expected);
});

test('adding the first Markdown files leaves generated output unchanged', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript']),
        'package.json': '{"packageManager":"npm@11.0.0"}',
        'source.ts': 'export {};\n',
    });
    const before = buildGeneratedFiles(await openSession(sandbox.path));
    await createFileTree(sandbox.path, {
        'README.md': '# Notes\n',
    });
    runGitStep(sandbox.path, ['add', '-A']);
    expect(buildGeneratedFiles(await openSession(sandbox.path))).toStrictEqual(before);
});

test('format.indent_width reaches EditorConfig, Prettier and each config file', async () => {
    const width = 6;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['format', 'toml', 'python', 'swift', 'sql', 'markdown', 'bash'], {
            level: 'all',
            rules: true,
            tables: stringify({ format: { indent_width: width } }),
        }),
        'sample.yaml': 'key: value\n',
        'sample.sh': 'echo example\n',
        'sample.md': '# Sample\n',
        'sample.py': 'value = 1\n',
        'sample.sql': 'SELECT 1;\n',
        'Sample.swift': SWIFT_VALUE_SOURCE,
    });

    const session = await openSession(sandbox.path);
    const generated = new Map(buildGeneratedFiles(session).files.map((file) => [file.path, file.content]));
    await writeFile(join(sandbox.path, '.editorconfig'), generated.get('.editorconfig')!);
    const path = join(sandbox.path, 'sample.yaml');
    const editor = await prettier.resolveConfig(path, { editorconfig: true, useCache: false });
    expect(editor?.tabWidth).toBe(width);
    const configuration = JSON.parse(generated.get(getManifestTarget('format', 'prettier.json'))!) as Options;
    expect(configuration.tabWidth).toBe(width);
    const ruff: unknown = parseToml(generated.get(getManifestTarget('python', 'ruff.toml'))!);
    expect(ruff).toHaveProperty('indent-width', width);
    const taplo: unknown = parseToml(generated.get(getManifestTarget('toml', 'taplo.toml'))!);
    expect(taplo).toMatchObject({
        formatting: { indent_string: ' '.repeat(width) },
    });
    expect(generated.get(getManifestTarget('sql', 'sqlfluff.cfg'))).toContain(`tab_space_size = ${String(width)}`);
    expect(generated.get(getManifestTarget('swift', 'swiftformat'))).toContain(`--indent ${String(width)}\n`);
});
