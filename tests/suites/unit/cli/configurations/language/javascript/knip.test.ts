import { test, expect } from 'bun:test';
import { pathToFileURL } from 'node:url';
import { createFileTree } from 'testdirs';
import { join, basename } from 'node:path';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { compareText } from '#cli/system/text/order.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { writeLauncher } from '#tests/setup/system/programs.ts';
import type { KnipConfig } from '#tests/types/configurations.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { EMPTY_DEFAULT_SOURCE } from '#tests/config/setup/languages.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getManifestTarget, readGeneratedFile } from '#tests/setup/cli/generated-files.ts';
import { toolModules, linkInstalledModules } from '#tests/setup/sandboxes/node-modules.ts';

import {
    KNIP_UNUSED_FILES,
    KNIP_POINTER_FILES,
    KNIP_COMPONENT_FILES,
    KNIP_WORKSPACE_FILES,
} from '#tests/config/configurations/language/javascript/checks.ts';

/**
Give the project a Knip that gspot accepts. gspot refuses a tool file that links out of the repository, so the package
holds its own package.json and an entry file that loads the installed Knip.
*/
async function linkKnip(root: string): Promise<void> {
    const knip = join(toolModules, 'knip');
    const modules = join(root, GSPOT_PATHS.nodeModules);
    const entry = pathToFileURL(join(knip, 'bin/knip.js')).href;
    await createFileTree(join(modules, 'knip'), {
        'package.json': await readFile(join(knip, 'package.json'), 'utf8'),
        'bin/knip.js': `import ${JSON.stringify(entry)};\n`,
    });
    await writeLauncher(join(modules, '.bin/knip'), ['node', join(modules, 'knip/bin/knip.js')]);
    await linkInstalledModules(modules);
}

async function writeKnipProject(root: string, settings: string, files: Record<string, string>): Promise<void> {
    const target = getManifestTarget('javascript', 'knip.json');
    const configuration = await readGeneratedFile(settings, target, files);
    await createFileTree(root, { ...files, 'gspot.toml': settings, [target]: configuration });
    await linkKnip(root);
}

async function listKnipFindings(root: string, rule: string): Promise<Array<{ file: string; rule: string }>> {
    const findings = await runSandboxCheck(root, 'javascript/knip');
    return findings.filter((finding) => finding.rule === rule).map(({ file }) => ({ file, rule }));
}

test('Knip finds unused framework component files and uses the entry points of each scope', async () => {
    await using sandbox = await createGitSandbox({});
    const settings = buildSandboxSettings(['javascript'], {
        level: 'all',
        tables: `\ntest_files = ["native-tests/**"]\n[javascript]\nentry_files = ["main.js"]\n[[scope]]\npath = "child"\n\nconfigurations = ["javascript"]\ntest_files = ["verification/**"]\n[scope.javascript]\nentry_files = ["main.js"]\n`,
    });
    await writeKnipProject(sandbox.path, settings, KNIP_COMPONENT_FILES);
    const findings = await listKnipFindings(sandbox.path, 'files');
    expect(findings.toSorted((left, right) => compareText(left.file, right.file))).toStrictEqual(
        KNIP_UNUSED_FILES.map((file) => ({
            file,
            rule: 'files',
        })),
    );
});

test('Knip takes its default entry files at the root and under src', async () => {
    await using sandbox = await createGitSandbox({});
    const files = {
        'package.json': '{"name":"native-project","private":true,"type":"module"}',
        'cli.ts': 'export const value = 1;\n',
        'src/main.tsx': 'export const value = 1;\n',
        'src/unused.ts': 'export const value = 1;\n',
    };
    await writeKnipProject(sandbox.path, buildSandboxSettings(['javascript']), files);
    expect(await listKnipFindings(sandbox.path, 'files')).toStrictEqual([{ file: 'src/unused.ts', rule: 'files' }]);
});

test('Knip reports each unused dependency that you declare, also when it names a gspot tool', async () => {
    await using sandbox = await createGitSandbox({});
    const files = {
        'package.json':
            '{"name":"native-project","private":true,"type":"module","dependencies":{"vale":"0.0.0","sample-unused-package":"1.0.0","prettier":"0.0.0-test","eslint-config-prettier":"0.0.0-test","@gspothq/eslint-plugin":"0.0.0"}}',
        'main.js': 'export const value = 1;\n',
    };
    await writeKnipProject(sandbox.path, buildSandboxSettings(['javascript'], { level: 'all' }), files);
    expect(await listKnipFindings(sandbox.path, 'dependencies')).toStrictEqual(
        Array.from({ length: 5 }, () => ({ file: 'package.json', rule: 'dependencies' })),
    );
});

test('Knip treats script configuration files as entries and ignores pointer files', async () => {
    await using sandbox = await createGitSandbox({
        ...KNIP_POINTER_FILES,
        'gspot.toml': buildSandboxSettings(['javascript', 'markdown'], {
            level: 'all',
            tables: `\n[javascript]\nentry_files = ["main.js"]\n[[scope]]\npath = "child"\n\nconfigurations = ["javascript", "markdown"]\n[scope.javascript]\nentry_files = ["main.js"]\n`,
        }),
    });

    using session = await openSession(sandbox.path);
    const generated = buildGeneratedFiles(session).files;
    const pointers = generated.filter(({ path }) =>
        ['eslint.config.mjs', 'prettier.config.mjs', '.markdownlint.jsonc'].includes(basename(path)),
    );
    const configuration = generated.find(({ path }) => path === getManifestTarget('javascript', 'knip.json'))!;
    await createFileTree(
        sandbox.path,
        Object.fromEntries([configuration, ...pointers].map(({ path, content }) => [path, content])),
    );
    await linkKnip(sandbox.path);
    await writeFile(join(sandbox.path, 'unused.js'), 'export const unused = 1;\n');
    expect(await listKnipFindings(sandbox.path, 'files')).toStrictEqual([{ file: 'unused.js', rule: 'files' }]);
});

test("Knip gets each scope's test_files as entry points without sibling leaks", async () => {
    const settings = buildSandboxSettings(['javascript'], {
        level: 'all',
        tables: 'test_files = ["specifications/**"]\n[[scope]]\npath = "app"\n\ntest_files = ["verification/**"]\n[[scope]]\npath = "app/deep"\n\ntest_files = []\n[[scope]]\npath = "sibling"\n\ntest_files = ["sibling-tests/**"]\n',
    });
    const content = await readGeneratedFile(settings, getManifestTarget('javascript', 'knip.json'), {
        'package.json': '{"private":true,"workspaces":["app","app/deep","sibling"]}',
        'source.js': 'export {};\n',
        'app/package.json': '{"private":true}',
        'app/deep/package.json': '{"private":true}',
        'sibling/package.json': '{"private":true}',
    });
    const { workspaces } = JSON.parse(content) as KnipConfig;
    const testGlobs = new Set(['**/tests/**', 'specifications/**', 'verification/**', 'sibling-tests/**']);
    expect(
        Object.fromEntries(
            Object.entries(workspaces).map(([name, { entry }]) => [name, entry.filter((glob) => testGlobs.has(glob))]),
        ),
    ).toStrictEqual({
        '.': ['specifications/**'],
        app: ['verification/**'],
        'app/deep': [],
        sibling: ['sibling-tests/**'],
    });
});

test('Knip workspaces come from package workspaces, your entries and the configuration entry files', async () => {
    const files = KNIP_WORKSPACE_FILES;
    const settings = buildSandboxSettings(['javascript'], {
        tables: '[javascript]\nentry_files = ["cli.js"]\n[[scope]]\npath = "api"\n\nconfigurations = ["javascript"]\n[scope.javascript]\nentry_files = ["serve.js"]\n[[scope]]\npath = "lib"\n\nconfigurations = ["javascript"]\n',
    });
    const knip = JSON.parse(
        await readGeneratedFile(settings, getManifestTarget('javascript', 'knip.json'), files),
    ) as KnipConfig;
    const namedFiles = new Set(['cli.js', 'serve.js', 'eslint.config.mjs']);
    expect(
        Object.fromEntries(
            Object.entries(knip.workspaces).map(([name, { entry }]) => [
                name,
                entry.filter((glob) => namedFiles.has(glob)),
            ]),
        ),
    ).toStrictEqual({ '.': ['cli.js', 'eslint.config.mjs'], api: ['serve.js'], web: [] });
});

test('Knip writes only the ignores of code files and the tool binaries that a script calls', async () => {
    const settings = buildSandboxSettings(['javascript'], {
        tables: '[[ignore]]\ncheck = "javascript/knip"\npaths = ["vendor/**/*.js", "vendor/**/*.md"]\nreason = "The vendored files keep their upstream layout."\n',
    });
    const knip = JSON.parse(
        await readGeneratedFile(settings, getManifestTarget('javascript', 'knip.json'), {
            'package.json': '{"private":true,"type":"module","scripts":{"lint":"eslint . && echo done"}}',
            'vendor/lib/index.js': 'export const value = 1;\n',
            'vendor/lib/README.md': '# Library\n',
        }),
    ) as KnipConfig;
    expect(knip.ignoreBinaries).toStrictEqual(['eslint']);
    expect(knip.ignore).toContain('**/node_modules/**');
    expect(knip.ignore).not.toContain('**/.env');
    expect(knip.ignore.filter((glob) => glob.startsWith('vendor/'))).toStrictEqual([
        'vendor/**/*.js',
        'vendor/**/*.js/**',
        'vendor/**/*.md/**',
    ]);
});

test('Knip reads node_modules/.bin/eslint in a script as the eslint binary', async () => {
    const knip = JSON.parse(
        await readGeneratedFile(buildSandboxSettings(['javascript']), getManifestTarget('javascript', 'knip.json'), {
            'package.json': '{"private":true,"type":"module","scripts":{"lint":"node_modules/.bin/eslint ."}}',
        }),
    ) as KnipConfig;
    expect(knip.ignoreBinaries).toStrictEqual(['eslint']);
});

test('Knip keeps a declared package that a mise file task runs through a package runner', async () => {
    const knip = JSON.parse(
        await readGeneratedFile(buildSandboxSettings(['javascript']), getManifestTarget('javascript', 'knip.json'), {
            'package.json': JSON.stringify({
                private: true,
                devDependencies: { wrangler: '4.0.0', 'left-pad': '1.3.0', 'acme-cli': '2.0.0' },
            }),
            'main.js': 'export const value = 1;\n',
            '.mise/tasks/deploy':
                '#!/usr/bin/env bash\n# npx left-pad\necho "#" issue#4; bunx wrangler@4 deploy # npx left-pad\n',
            'mise-tasks/typecheck': '#!/usr/bin/env bash\nnpx --yes undeclared-tool\nnpx acme-cli\n',
        }),
    ) as { ignoreDependencies: string[] };
    expect(knip.ignoreDependencies.filter((name) => ['acme-cli', 'wrangler'].includes(name))).toStrictEqual([
        'acme-cli',
        'wrangler',
    ]);
    expect(knip.ignoreDependencies).not.toContain('left-pad');
    expect(knip.ignoreDependencies).not.toContain('undeclared-tool');
});

test('Knip treats script patterns and the ESLint import chain as used entries, and reports an unused module', async () => {
    await using sandbox = await createGitSandbox({});
    await writeKnipProject(sandbox.path, buildSandboxSettings(['javascript']), {
        'package.json': '{"private":true,"type":"module"}',
        'scripts/check-notes.mjs': 'console.log("checked");\n',
        'tools/lint/plugin.mjs': EMPTY_DEFAULT_SOURCE,
        'eslint.config.mjs': 'import plugin from "./tools/lint/plugin.mjs"; export default [plugin];\n',
        'unused.mjs': 'export const unused = 1;\n',
    });
    expect(await listKnipFindings(sandbox.path, 'files')).toStrictEqual([{ file: 'unused.mjs', rule: 'files' }]);
});

test('Knip keeps nested entry files alongside inherited entries and their exclusions', async () => {
    const tables = stringify({
        javascript: { entry_files: ['tools/**', '**/shared/**', '!**/shared/private/**'] },
        scope: [{ path: 'api', javascript: { entry_files: ['routes/**', '!routes/dead.js'] } }],
    });
    const settings = buildSandboxSettings(['javascript'], { tables });
    const knip = JSON.parse(
        await readGeneratedFile(settings, getManifestTarget('javascript', 'knip.json'), KNIP_WORKSPACE_FILES),
    ) as KnipConfig;
    const expected = ['**/shared/**', '!**/shared/private/**', 'routes/**', '!routes/dead.js'];
    const child = knip.workspaces['api']!.entry;
    expect(child.filter((pattern) => expected.includes(pattern))).toStrictEqual(expected);
    expect(child).not.toContain('tools/**');
    expect(knip.workspaces['.']!.entry).toContain('tools/**');
    expect(knip.workspaces['.']!.entry).not.toContain('routes/**');
});
