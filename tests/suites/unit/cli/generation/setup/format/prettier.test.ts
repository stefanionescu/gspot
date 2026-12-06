import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { getTable } from '#cli/settings/tables.ts';
import { openSession } from '#cli/engine/session.ts';
import { parseSettings } from '#cli/settings/parse.ts';
import { planSandboxInit } from '#tests/setup/cli/init.ts';
import { captureTerminal } from '#tests/setup/system/terminal.ts';
import { PRETTIER_SCRIPT_NOTE } from '#cli/config/generation/setup.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import type { FormatSettings } from '#cli/types/configurations/general.ts';

import {
    FORMAT_FILE_CASES,
    SCOPE_FORMAT_FILES,
    PRETTIER_KEY_SAMPLE,
    FORMAT_WORKSPACE_FILES,
    UNREADABLE_PRETTIER_FILES,
} from '#tests/config/generation/setup.ts';

async function planScopeFormats(root: string): Promise<Array<{ path: string; format: FormatSettings }>> {
    const { settingsText } = await planSandboxInit(root, { configurations: ['format'] });
    const session = await openSession(root, { settings: parseSettings(settingsText, root) });
    return session.scopes.map(({ path, settings }) => ({ path, format: getTable(settings, 'format') }));
}

test.each([...FORMAT_FILE_CASES])('init reads the format settings from $name', async ({ files, expected }) => {
    await using sandbox = await createGitSandbox({ 'source.txt': 'source\n', ...files });
    const formats = await planScopeFormats(sandbox.path);
    expect(formats[0]?.format).toMatchObject(expected);
});

test('init reads the format settings of each scope', async () => {
    await using sandbox = await createGitSandbox(SCOPE_FORMAT_FILES);
    await createFileTree(sandbox.path, FORMAT_WORKSPACE_FILES);
    const formats = await planScopeFormats(sandbox.path);
    expect(
        formats.map(({ path, format: { indent_width, print_width, quotes } }) => [
            path,
            indent_width,
            print_width,
            quotes,
        ]),
    ).toStrictEqual([
        ['', 2, 90, 'double'],
        ['app', 6, 100, 'single'],
        ['app/deep', 6, 100, 'single'],
        ['sibling', 2, 90, 'double'],
    ]);
});

test('init carries the prettier key of package.json, which Prettier reads before .prettierrc', async () => {
    await using sandbox = await createGitSandbox(PRETTIER_KEY_SAMPLE.files);
    const { settings } = await planSandboxInit(sandbox.path, { configurations: ['format'] });
    expect(settings['format']).toMatchObject(PRETTIER_KEY_SAMPLE.format);
});

test.each([...UNREADABLE_PRETTIER_FILES])(
    'init names the format settings it cannot read from $path',
    async ({ path, text }) => {
        await using sandbox = await createGitSandbox({
            [path]: text,
            'source.js': 'export const count = 1;\n',
        });
        const { plan } = await planSandboxInit(sandbox.path, { configurations: ['format'] });
        expect([...plan.deleted, ...plan.write].find((file) => file.path === path)?.note).toContain(
            PRETTIER_SCRIPT_NOTE,
        );
    },
);

test.each([
    { path: 'prettier.config.mjs', text: 'export default { printWidth: 100, semi: false };\n' },
    { path: '.prettierrc.cjs', text: 'module.exports = { printWidth: 100, semi: false };\n' },
])('init reads the JavaScript Prettier config $path', async ({ path, text }) => {
    await using sandbox = await createGitSandbox({ [path]: text, 'source.js': 'export const count = 1;\n' });
    const { settings } = await planSandboxInit(sandbox.path, { configurations: ['format'] });
    expect(settings['format']).toMatchObject({ print_width: 100, semicolons: false });
});

test('init reads a Prettier config that prints without echoing its output', async () => {
    await using sandbox = await createGitSandbox({
        'prettier.config.mjs': "process.stdout.write('formatter std');\nexport default { semi: false };\n",
        'source.js': 'export const count = 1;\n',
    });
    using output = captureTerminal();
    const { settings } = await planSandboxInit(sandbox.path, { configurations: ['format'] });
    expect(settings['format']).toMatchObject({ semicolons: false });
    expect(output.stdout.join('') + output.stderr.join('')).not.toContain('formatter std');
});

test('init runs no Prettier config outside the root and the scopes', async () => {
    await using sandbox = await createGitSandbox({
        'tests/samples/prettier.config.mjs':
            "import { writeFileSync } from 'node:fs';\nwriteFileSync(new URL('ran', import.meta.url), '');\nexport default {};\n",
        'source.js': 'export const count = 1;\n',
    });
    await planSandboxInit(sandbox.path, { configurations: ['format'] });
    expect(existsSync(join(sandbox.path, 'tests/samples/ran'))).toBe(false);
});

test('init carries the tab, semicolon, comma, bracket, arrow, and prose options of Prettier', async () => {
    await using sandbox = await createGitSandbox({
        '.prettierrc.json': JSON.stringify({
            useTabs: true,
            semi: false,
            trailingComma: 'none',
            bracketSpacing: false,
            arrowParens: 'avoid',
            proseWrap: 'always',
        }),
        'source.ts': 'export {};\n',
    });
    const { settings } = await planSandboxInit(sandbox.path, { configurations: ['format'] });
    expect(settings['format']).toMatchObject({
        indent_style: 'tab',
        semicolons: false,
        trailing_commas: 'none',
        bracket_spacing: false,
        arrow_parens: 'avoid',
        prose_wrap: 'always',
    });
});
