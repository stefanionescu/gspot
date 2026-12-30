import { test, expect } from 'bun:test';
import type { TomlTable } from '#cli/types/settings.ts';
import { planSandboxInit } from '#tests/setup/cli/init.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('init leaves out an override that matches no tracked file', async () => {
    await using sandbox = await createGitSandbox({
        '.editorconfig': `[*]
indent_size = 2
[*.py]
indent_size = 4
[Makefile]
indent_style = tab
`,
        'source.js': 'export const value = 1;\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings['format']).toMatchObject({ indent_width: 2 });
    expect(settings['format']).not.toHaveProperty('override');
});

test('init leaves out an EditorConfig indent style of unset', async () => {
    await using sandbox = await createGitSandbox({
        '.editorconfig': `[*]
indent_style = space
[vendor/**]
indent_style = unset
indent_size = 3
`,
        'vendor/a.js': 'export const a = 1;\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect((settings['format'] as TomlTable)['override']).toStrictEqual([{ paths: ['vendor/**'], indent_width: 3 }]);
});

test('init reads the EditorConfig quote type, as Prettier does', async () => {
    await using sandbox = await createGitSandbox({
        '.editorconfig': '[*]\nquote_type = single\n',
        'source.js': 'export const value = 1;\n',
    });
    const { plan, settings } = await planSandboxInit(sandbox.path);
    expect((settings['format'] as TomlTable)['quotes']).toBe('single');
    expect(plan.carryover.find(({ path }) => path === '.editorconfig')?.carried).toContain('quote_type');
});
