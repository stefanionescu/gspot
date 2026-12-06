import { test, expect } from 'bun:test';
import { planSandboxInit } from '#tests/setup/cli/init.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CARRYOVER_ROW_CASES } from '#tests/config/generation/carryover.ts';
import { SCAN_FIRST_MESSAGE, UNREAD_CONFIG_MESSAGE } from '#cli/config/generation/setup.ts';

test('init turns the ignore files into ignore records, and keeps what matches a tracked file', async () => {
    await using sandbox = await createGitSandbox({
        '.prettierignore': '# output\ndist/\n*.min.js\nnothing-here/\n!dist/keep.js\n',
        'dist/bundle.js': 'export const a = 1;\n',
        'src/a.min.js': 'export const b = 1;\n',
    });
    const { plan, settings } = await planSandboxInit(sandbox.path);
    expect(settings['ignore']).toStrictEqual([
        {
            check: 'format/prettier',
            paths: ['**/dist/**', '**/*.min.js'],
            reason: 'Carried over from .prettierignore.',
        },
    ]);
    expect(plan.carryover.find(({ path }) => path === '.prettierignore')).toMatchObject({
        carried: ['**/dist/**', '**/*.min.js'],
        dropped: ['!dist/keep.js'],
    });
});

test.each([...CARRYOVER_ROW_CASES])('init goes on past $name, and the table names it', async ({ files, path, row }) => {
    await using sandbox = await createGitSandbox(files);
    const { plan } = await planSandboxInit(sandbox.path);
    expect(plan.carryover.find((each) => each.path === path)).toMatchObject(row);
});

test('a broken first Prettier config leaves the table and format.print_width in agreement', async () => {
    await using sandbox = await createGitSandbox({
        '.prettierrc': 'printWidth: [unclosed\n',
        '.prettierrc.json': '{ "printWidth": 100 }\n',
        'source.js': 'export const value = 1;\n',
    });
    const { plan, settings } = await planSandboxInit(sandbox.path);
    expect(plan.carryover.find(({ path }) => path === '.prettierrc.json')).toMatchObject({ carried: ['printWidth'] });
    expect(settings['format']).toMatchObject({ print_width: 100 });
});

test('a nested package.json that does not parse marks no scope, and one that parses with a script of the wrong type does', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"private":true}\n',
        'source.js': 'export const value = 1;\n',
        'tests/fixtures/broken/package.json': '{ nope',
        'tests/fixtures/numbers/package.json': '{"scripts":{"build":1}}',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings['scope']).toMatchObject([{ path: 'tests/fixtures/numbers' }]);
});

test('init sends the rules of an ESLint config to gspot scan, which can compare them', async () => {
    await using sandbox = await createGitSandbox({
        'eslint.config.mjs': 'export default [];\n',
        'package.json': '{"private":true,"type":"module"}\n',
        'src/a.js': 'export const a = 1;\n',
    });
    const { plan } = await planSandboxInit(sandbox.path);
    expect(plan.carryover.find(({ path }) => path === 'eslint.config.mjs')).toMatchObject({
        tool: 'eslint',
        dropped: [SCAN_FIRST_MESSAGE],
    });
});

test('init gives each replaced key of package.json its own carryover row', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"private":true,"commitlint":{},"eslintConfig":{},"stylelint":{}}\n',
        'src/a.css': 'a { color: red; }\n',
        'src/a.js': 'export const a = 1;\n',
    });
    const { plan } = await planSandboxInit(sandbox.path, { level: 'all' });
    expect(plan.carryover.filter(({ path }) => path === 'package.json')).toMatchObject([
        { tool: 'eslint', dropped: [SCAN_FIRST_MESSAGE] },
        { tool: 'stylelint', dropped: [SCAN_FIRST_MESSAGE] },
        { tool: 'commitlint', dropped: [UNREAD_CONFIG_MESSAGE] },
    ]);
});

test('init names each replaced config that it does not read', async () => {
    await using sandbox = await createGitSandbox({
        'ruff.toml': '[lint]\nselect = ["F"]\n',
        'tools/.ruff.toml': '[lint]\nselect = ["AIR"]\n',
        'tools/main.py': 'VALUE = 1\n',
        'sample/.prettierrc': '{"semi":false}\n',
        'sample/source.js': 'export const value = 1;\n',
    });
    const { plan } = await planSandboxInit(sandbox.path);
    expect(plan.carryover.filter(({ path }) => path !== 'ruff.toml')).toMatchObject([
        { path: 'sample/.prettierrc', dropped: [expect.stringContaining('init does not read this config')] },
        { path: 'tools/.ruff.toml', dropped: [expect.stringContaining('init does not read this config')] },
    ]);
});

test('init gives its own row to each key that it does not read in one package.json', async () => {
    // A lint folder is no scope, so init reads no config of its package.json.
    await using sandbox = await createGitSandbox({
        'lint/package.json': '{"private":true,"commitlint":{},"prettier":{"semi":false}}\n',
        'src/a.js': 'export const a = 1;\n',
    });
    const { plan } = await planSandboxInit(sandbox.path, { level: 'all' });
    expect(plan.carryover.filter(({ path }) => path === 'lint/package.json')).toMatchObject([
        { tool: 'commitlint', dropped: [UNREAD_CONFIG_MESSAGE] },
        { tool: 'prettier', dropped: [UNREAD_CONFIG_MESSAGE] },
    ]);
});

test('init names the words of a replaced typos config, which it drops', async () => {
    await using sandbox = await createGitSandbox({
        'typos.toml': '[default.extend-words]\nNebulix = "Nebulix"\n',
        'README.md': '# Example\n',
    });
    const { plan } = await planSandboxInit(sandbox.path);
    expect(plan.deleted.map(({ path }) => path)).toContain('typos.toml');
    expect(plan.carryover).toMatchObject([
        { path: 'typos.toml', tool: 'typos', dropped: [expect.stringContaining('spelling.allowed_words')] },
    ]);
});
