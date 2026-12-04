import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { testdir, createFileTree } from 'testdirs';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { APP_SCOPE_SETTINGS } from '#tests/config/setup/sandboxes.ts';
import { buildEslint, listLintMessages, listLintFindings } from '#tests/setup/eslint/lint.ts';

import {
    TEST_IMPORT_CASES,
    TEST_FILE_MESSAGE,
    OUTSIDE_TEST_FILES,
    OUTSIDE_TEST_TABLES,
    TEST_IMPORT_TSCONFIG,
    TEST_IMPORT_RULE_FILES,
    TEST_IMPORT_RULE_TABLES,
    TEST_IMPORT_RULE_FINDINGS,
} from '#tests/config/configurations/language/javascript/boundaries.ts';

test('import rules skip your test files in each scope and check other files', async () => {
    await using sandbox = await testdir({
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all', tables: TEST_IMPORT_RULE_TABLES }),
        'package.json': '{"name":"boundaries","private":true,"type":"module"}',
        'storage/value.js': 'export const value = 1;\n',
        'apps/api/storage/value.js': 'export const value = 1;\n',
        ...TEST_IMPORT_RULE_FILES,
    });

    const eslint = await buildEslint(sandbox.path);
    expect(
        await listLintFindings(eslint, sandbox.path, Object.keys(TEST_IMPORT_RULE_FILES), ['boundaries/dependencies']),
    ).toStrictEqual([...TEST_IMPORT_RULE_FINDINGS]);
});

test('at level all, a file may not import a test file, and the message says why', async () => {
    await using sandbox = await testdir({
        ...OUTSIDE_TEST_FILES,
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all', tables: OUTSIDE_TEST_TABLES }),
    });
    const eslint = await buildEslint(sandbox.path);
    expect(await listLintMessages(eslint, 'app/source.js', 'boundaries/dependencies')).toStrictEqual([
        TEST_FILE_MESSAGE,
    ]);
});

test('a file outside test_files may not import a test file, in root and child scopes, at all', async () => {
    await using sandbox = await testdir();
    const settings = buildSandboxSettings(['typescript'], {
        level: 'all',
        tables: APP_SCOPE_SETTINGS,
    });
    await createFileTree(sandbox.path, {
        'gspot.toml': settings,
        'package.json': '{"private":true,"type":"module"}',
        'tsconfig.json': TEST_IMPORT_TSCONFIG,
        'app/tsconfig.json': TEST_IMPORT_TSCONFIG,
        ...Object.fromEntries(
            ['', 'app/'].flatMap((prefix) =>
                Object.entries({
                    'src/value.ts': 'export const value = 1;\nexport type Value = number;\n',
                    'tests/value.ts': 'export const value = 1;\nexport type Value = number;\n',
                    'other/value.test.ts': 'export const value = 1;\n',
                } as const).map(([path, source]) => [prefix + path, source]),
            ),
        ),
    });
    const files = ['', 'app/'].flatMap((prefix) =>
        TEST_IMPORT_CASES.map((row, index) => ({
            ...row,
            path: `${prefix}${row.folder}/case${String(index)}.ts`,
        })),
    );
    for (const row of files) await writeFile(join(sandbox.path, row.path), row.source);
    const eslint = await buildEslint(sandbox.path);
    for (const row of files) {
        expect(await listLintFindings(eslint, sandbox.path, [row.path], ['boundaries/dependencies'])).toStrictEqual(
            row.rejected ? [{ file: row.path, rule: 'boundaries/dependencies', line: 1 }] : [],
        );
    }
});
