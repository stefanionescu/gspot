import { test, expect } from 'bun:test';
import { findValueAt } from '#cli/system/tables.ts';
import { planSandboxInit } from '#tests/setup/cli/init.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { IMPORT_STYLE_CASES } from '#tests/config/configurations/language/javascript/plugins.ts';

test.each([...IMPORT_STYLE_CASES])('init writes the import style of $name', async ({ files, expected }) => {
    await using sandbox = await createGitSandbox(files);
    const { settings } = await planSandboxInit(sandbox.path);
    expect(findValueAt(settings, ['javascript', 'import_extension'])).toBe(expected);
});

test.each([
    ["import { value } from './value.ts';\n", 'ts'],
    ["import { value } from './value';\n", undefined],
])('a tsconfig that allows .ts imports wins over React only when the imports use .ts: %j', async (source, expected) => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"private":true,"type":"module","dependencies":{"react":"19.1.1"}}',
        'tsconfig.json': '{"compilerOptions":{"allowImportingTsExtensions":true,"noEmit":true}}',
        'src/main.ts': source,
        'src/value.ts': 'export const value = 1;\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(findValueAt(settings, ['javascript', 'import_extension'])).toBe(expected);
});

test('a nodenext tsconfig wins over the React import extension', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"private":true,"workspaces":["packages/ui"]}',
        'packages/ui/package.json': '{"private":true,"type":"module","dependencies":{"react":"19.1.1"}}',
        'packages/ui/tsconfig.json': '{"compilerOptions":{"module":"NodeNext","moduleResolution":"NodeNext"}}',
        'packages/ui/src/button.tsx': 'export const Button = () => null;\n',
    });
    const { settings } = await planSandboxInit(sandbox.path);
    expect(settings).toMatchObject({
        scope: [{ path: 'packages/ui', javascript: { import_extension: 'js' } }],
    });
});
