import prettier from 'prettier';
import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { findValueAt } from '#cli/system/tables.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { openSession } from '#cli/engine/session.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { parse, stringify } from '@decimalturn/toml-patch';
import { openFileSystem } from '#cli/system/files/open.ts';
import { prepareEslint } from '#tests/setup/eslint/lint.ts';
import { writeGeneratedFiles } from '#cli/generation/write.ts';
import { buildConfigs } from '#cli/generation/configs/build.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SWIFT_VALUE_SOURCE } from '#tests/config/setup/languages.ts';
import { buildIgnoreSections } from '#cli/generation/configs/ignores.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getManifestTarget, readGeneratedFile } from '#tests/setup/cli/generated-files.ts';

import {
    NEGATED_IGNORE,
    LANGUAGE_IGNORES,
    PATH_IGNORE_CASES,
    IGNORE_LIST_SETTINGS,
    EXTGLOB_IGNORE_TABLES,
    PRETTIER_IGNORE_CASES,
    IGNORED_PYTHON_PROJECT,
    PRETTIER_IGNORE_SETTINGS,
} from '#tests/config/generation/configs.ts';

test('an ignore with a ! path stays out of every generated ignore list, so each tool reads the file it puts back', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript', 'typescript', 'format', 'spelling'], {
            level: 'all',
            tables: NEGATED_IGNORE,
        }),
        'src/keep.ts': 'export const kept = 1;\n',
        'src/omit.ts': 'export const omitted = 1;\n',
    });
    using session = await openSession(sandbox.path);
    const output = buildGeneratedFiles(session);
    const prettierIgnore = output.files.find(({ path }) => path === '.prettierignore')!.content;
    const ignorePath = join(sandbox.path, '.prettierignore');
    await writeFile(ignorePath, prettierIgnore);
    const keep = join(sandbox.path, 'src/keep.ts');
    const { ignored } = await prettier.getFileInfo(keep, { ignorePath, resolveConfig: false });
    expect(ignored).toBe(false);
    const eslint = await prepareEslint(sandbox.path);
    expect(await eslint.isPathIgnored('src/keep.ts')).toBe(false);
    const eslintPath = getManifestTarget('javascript', 'eslint/eslint.mjs');
    const eslintConfig = output.files.find(({ path }) => path === eslintPath)!.content;
    expect(eslintConfig).not.toContain('"src/**"');
    const typos: unknown = parse(output.files.find(({ path }) => path.endsWith('/typos.toml'))!.content);
    expect(findValueAt(typos, ['files', 'extend-exclude'])).not.toContain('src/**');
    const knip = JSON.parse(output.files.find(({ path }) => path.endsWith('/knip.json'))!.content) as {
        ignore: string[];
    };
    expect(knip.ignore).not.toContain('src/**');
    const jsconfig = JSON.parse(output.files.find(({ path }) => path.endsWith('/jsconfig.json'))!.content) as {
        exclude: string[];
    };
    expect(jsconfig.exclude.filter((path) => path.includes('src'))).toStrictEqual([]);
    const jscpd = JSON.parse(output.files.find(({ path }) => path.endsWith('/jscpd.json'))!.content) as {
        ignore: string[];
    };
    expect(jscpd.ignore.filter((path) => path.includes('src'))).toStrictEqual([]);
});

test('an ignore path that starts with an extglob such as !(generated) stays in the jscpd ignore', async () => {
    const settings = buildSandboxSettings(['bash'], { level: 'all', tables: EXTGLOB_IGNORE_TABLES });
    const jscpd = JSON.parse(
        await readGeneratedFile(settings, getManifestTarget('structure', 'jscpd.json'), { 'run.sh': 'echo run\n' }),
    ) as { ignore: string[] };
    expect(jscpd.ignore).toContain('!(generated)/**');
});

test.each([true, false])('generated file lists include the CI workflow only when enabled: %p', async (enabled) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            rules: true,
            tables: stringify({ ci: { enabled, provider: 'github' } }),
        }),
    });
    using session = await openSession(sandbox.path);
    const generated = buildGeneratedFiles(session);
    const prettierIgnore = generated.files.find(({ path }) => path === '.prettierignore')!.content;
    const typos = generated.files.find(({ path }) => path.endsWith('/typos.toml'))!.content;
    const attributes = generated.blocks.find(({ path }) => path === '.gitattributes')!.body;
    for (const text of [prettierIgnore, typos]) {
        expect(text.includes('.github/workflows/gspot.yml')).toBe(enabled);
    }
    expect(attributes).not.toContain('.github/workflows/gspot.yml');
});

test.each([
    {
        name: 'a pointer file that the scopes inherit from the root',
        settings: buildSandboxSettings(['markdown'], {
            scopes: [
                { path: 'app', configurations: [] },
                { path: 'docs', configurations: [] },
            ],
        }),
        files: { 'README.md': '# Root\n', 'app/README.md': '# App\n', 'docs/README.md': '# Docs\n' },
        patterns: ['/.markdownlint.jsonc'],
    },
    {
        name: 'the pointer file of a scope with no root config',
        settings: buildSandboxSettings([], { scopes: [{ path: 'app', configurations: ['markdown'] }] }),
        files: { 'app/README.md': '# App\n' },
        patterns: ['/app/.markdownlint.jsonc'],
    },
])('the generated path ignores name $name once', async ({ settings, files, patterns }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': settings, ...files });
    using session = await openSession(sandbox.path);
    const ignored = buildIgnoreSections(session, buildConfigs(session)).find(({ key }) => key === 'gspot')!.patterns;
    expect(ignored.filter((path) => path.endsWith('.markdownlint.jsonc'))).toStrictEqual([...patterns]);
});

test.each([...PRETTIER_IGNORE_CASES])(
    'the generated .prettierignore ignores $file: $ignored',
    async ({ file, ignored }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(PRETTIER_IGNORE_SETTINGS.configurations, {
                rules: true,
                tables: stringify({ ignore: PRETTIER_IGNORE_SETTINGS.ignore }),
            }),
            '.gitattributes': '/generated/** linguist-generated\n/vendored/** linguist-vendored\n',
            'package.json': '{"packageManager":"pnpm@9.0.0"}',
            'source.ts': 'export const value = 1;\n',
            [file]: 'const value={enabled:true};\n',
        });

        using session = await openSession(sandbox.path);
        const generated = buildGeneratedFiles(session).files.find(({ path }) => path === '.prettierignore')!;
        const ignorePath = join(sandbox.path, generated.path);
        await writeFile(ignorePath, generated.content);
        const result = await prettier.getFileInfo(join(sandbox.path, file), { ignorePath, resolveConfig: false });
        expect(result.ignored).toBe(ignored);
    },
);

test.each([...PATH_IGNORE_CASES])(
    '$check: a check-wide path ignore reaches the config file and a rule or other-check ignore does not',
    async ({ configuration, check, file, nativePath }) => {
        const path = getManifestTarget(configuration, file);
        const settings = stringify({
            level: 'all',
            configurations: [...new Set([configuration, 'javascript'])],
            ignore: [
                { check, paths: ['selected/**'], reason: 'This generated sample has its own source owner.' },
                {
                    check,
                    rule: 'example-rule',
                    paths: ['rule-only/**'],
                    reason: 'Only this one finding rule is accepted.',
                },
                {
                    check: 'docs/missing-paths',
                    paths: ['other/**'],
                    reason: 'Only documentation paths are accepted here.',
                },
            ],
        });
        const content = await readGeneratedFile(settings, path, { 'source.js': 'export const port = 8080;\n' });
        const parsed: unknown = path.endsWith('.toml') ? parse(content) : (JSON.parse(content) as unknown);
        const patterns = findValueAt(parsed, nativePath);
        expect(patterns).toContain('selected/**');
        expect(patterns).not.toContain('rule-only/**');
        expect(patterns).not.toContain('other/**');
    },
);

test.each([...LANGUAGE_IGNORES])(
    '$name: Prettier ignores only the folders of the selected languages',
    async ({ configurations, scopes, ignored, kept }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(configurations, { rules: true, scopes }),
            'source.js': 'const value = 1;\n',
            'source.py': 'value = 1\n',
            'Source.swift': SWIFT_VALUE_SOURCE,
            'readme.md': '# Example\n',
            'web/source.js': 'const value = 1;\n',
            'web/readme.md': '# Example\n',
        });
        using session = await openSession(sandbox.path);
        const files = new Map(buildGeneratedFiles(session).files.map(({ path, content }) => [path, content]));
        const prettierignore = files.get('.prettierignore')!;
        await writeFile(join(sandbox.path, '.prettierignore'), prettierignore);
        const paths = [...ignored.map((path) => [path, true] as const), ...kept.map((path) => [path, false] as const)];
        for (const [path, expected] of paths) {
            const source = join(sandbox.path, 'web', path, path.endsWith('/') ? 'source.js' : '');
            const information = await prettier.getFileInfo(source, {
                ignorePath: join(sandbox.path, '.prettierignore'),
                withNodeModules: true,
                resolveConfig: false,
            });
            expect(information.ignored, path).toBe(expected);
        }
    },
);

test('the ignore lists name only the files that gspot writes, and Ruff gets only folders and Python files', async () => {
    await using sandbox = await createGitSandbox({
        'apps/web/package.json': '{"name":"web","private":true}\n',
        'apps/web/source.js': 'export const value = 1;\n',
        'apps/web/style.css': 'a { color: red; }\n',
        'services/api/pyproject.toml': IGNORED_PYTHON_PROJECT,
        'services/api/source.py': 'VALUE = 1\n',
        'README.md': '# Example\n',
        'source.js': 'export const other = 2;\n',
        'gspot.toml': buildSandboxSettings(['javascript', 'python', 'markdown'], IGNORE_LIST_SETTINGS),
    });
    using session = await openSession(sandbox.path);
    const files = buildGeneratedFiles(session).files;
    const written = files
        .map(({ path }) => path)
        .filter((path) => !path.startsWith(`${GSPOT_FOLDER}/`))
        .map((path) => `/${path}`);
    const listed = buildIgnoreSections(session, buildConfigs(session))
        .find(({ key }) => key === 'gspot')!
        .patterns.filter((pattern) => !pattern.startsWith(`${GSPOT_FOLDER}/`));
    expect(listed.toSorted(compareText)).toStrictEqual([...written, '.gspot-copies/**'].toSorted(compareText));
    const ruff = files.find(({ path }) => path.startsWith(`${GSPOT_FOLDER}/`) && path.endsWith('ruff.toml'))!;
    const excluded = (parse(ruff.content) as { 'extend-exclude': string[] })['extend-exclude'];
    expect(excluded).toContain('../../../.gspot/**');
    expect(excluded).toContain('../../../.gspot-copies/**');
    expect(excluded.filter((pattern) => !pattern.endsWith('/**') && !pattern.endsWith('.py'))).toStrictEqual([]);
});

test('each submodule checkout gets an ignore pattern of its own', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['javascript']) });
    runGitStep(sandbox.path, ['update-index', '--add', '--cacheinfo', `160000,${'a'.repeat(40)},vendor/library`]);
    using session = await openSession(sandbox.path);
    expect(
        buildIgnoreSections(session, buildConfigs(session)).find(({ key }) => key === 'submodules')?.patterns,
    ).toStrictEqual(['/vendor/library/']);
});

test('a second write of the generated files gives the same files when .prettierignore covers every source file', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all' }),
        'source/build/value.js': 'export const value = 1;\n',
        'coverage/value.js': 'export const value = 1;\n',
    });
    const outputs: string[][] = [];
    const unchanged = [];
    const fileSystem = openFileSystem(sandbox.path);
    for (const _pass of [1, 2]) {
        using session = await openSession(sandbox.path);
        const output = buildGeneratedFiles(session);
        const report = await writeGeneratedFiles(session, output, fileSystem);
        unchanged.push(report.unchanged.includes('.prettierignore'));
        outputs.push(output.files.map(({ path, content }) => `${path}\n${content}`));
    }
    expect(unchanged).toStrictEqual([false, true]);
    expect(outputs[1]).toStrictEqual(outputs[0]);
});

test('root paths in the generated-files section are anchored, so an authored tools/eslint.config.mjs stays checked', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['format', 'javascript'], { level: 'all' }),
        'source.js': 'export const value = 1;\n',
        'tools/eslint.config.mjs': 'export default [];\n',
    });
    using session = await openSession(sandbox.path);
    const output = buildGeneratedFiles(session);
    const ignoreFile = output.files.find(({ path }) => path === '.prettierignore')!;
    expect(ignoreFile.content.split('\n')).toContain('/eslint.config.mjs');
    const ignorePath = join(sandbox.path, ignoreFile.path);
    await writeFile(ignorePath, ignoreFile.content);
    const options = { ignorePath, resolveConfig: false };
    const root = await prettier.getFileInfo(join(sandbox.path, 'eslint.config.mjs'), options);
    const authored = await prettier.getFileInfo(join(sandbox.path, 'tools/eslint.config.mjs'), options);
    expect({ root: root.ignored, authored: authored.ignored }).toStrictEqual({ root: true, authored: false });
    const jscpd = output.files.find(({ path }) => path.endsWith('/jscpd.json'))!;
    const ignored = findValueAt(JSON.parse(jscpd.content), ['ignore']);
    expect(ignored).toContain('eslint.config.mjs');
    expect(ignored).not.toContain('**/eslint.config.mjs');
});

test('the generated tool configs leave out what the tracked .gitignore files ignore', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python', 'spelling']),
        '.gitignore': 'other/\n/build\n',
        'main.py': 'VALUE = 1\n',
    });
    runGitStep(sandbox.path, ['add', '--', 'gspot.toml', '.gitignore', 'main.py']);
    using session = await openSession(sandbox.path);
    const { files } = buildGeneratedFiles(session);
    const pyright = JSON.parse(files.find(({ path }) => path.endsWith('/basedpyright.json'))!.content) as {
        exclude: string[];
    };
    expect(pyright.exclude).toContain('../../../**/other/**');
    const typos: unknown = parse(files.find(({ path }) => path.endsWith('/typos.toml'))!.content);
    expect(findValueAt(typos, ['files', 'extend-exclude'])).toEqual(expect.arrayContaining(['other/', '/build']));
});
