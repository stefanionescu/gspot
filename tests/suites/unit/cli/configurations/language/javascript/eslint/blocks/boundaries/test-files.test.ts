import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { LEVELS } from '#cli/config/manifests.ts';
import { testdir, createFileTree } from 'testdirs';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { APP_SCOPE_SETTINGS } from '#tests/config/setup/sandboxes.ts';
import { VALUE_TYPE_SOURCE } from '#tests/config/configurations/language/javascript/plugins.ts';
import { prepareEslint, listLintMessages, listLintFindings } from '#tests/setup/eslint/lint.ts';

import {
    TEST_IMPORT_CASES,
    TEST_FILE_MESSAGE,
    OUTSIDE_TEST_FILES,
    OUTSIDE_TEST_TABLES,
    TEST_IMPORT_TSCONFIG,
    TEST_IMPORT_RULE_FILES,
    TEST_IMPORT_RULE_TABLES,
    OUTSIDE_TEST_TRPC_TABLES,
    TEST_IMPORT_RULE_FINDINGS,
} from '#tests/config/configurations/language/javascript/boundaries.ts';

test.each([...LEVELS])(
    'a test file under an import rule follows that rule at level %s, in each scope, like any other file',
    async (level) => {
        await using sandbox = await testdir({
            'gspot.toml': buildSandboxSettings(['javascript'], { level, tables: TEST_IMPORT_RULE_TABLES }),
            'package.json': '{"name":"boundaries","private":true,"type":"module"}',
            'storage/value.js': 'export const value = 1;\n',
            'apps/api/storage/value.js': 'export const value = 1;\n',
            ...TEST_IMPORT_RULE_FILES,
        });
        const eslint = await prepareEslint(sandbox.path);
        expect(
            await listLintFindings(eslint, sandbox.path, Object.keys(TEST_IMPORT_RULE_FILES), [
                'boundaries/dependencies',
            ]),
        ).toStrictEqual([...TEST_IMPORT_RULE_FINDINGS]);
    },
);

test.each([
    { level: 'basic', trpc: false },
    { level: 'basic', trpc: true },
    { level: 'all', trpc: false },
] as const)(
    'a test file that no import rule matches may import any file, at level $level, with tRPC $trpc',
    async ({ level, trpc }) => {
        await using sandbox = await testdir({
            ...OUTSIDE_TEST_FILES,
            'gspot.toml': trpc
                ? buildSandboxSettings(['javascript', 'trpc'], { level, tables: OUTSIDE_TEST_TRPC_TABLES })
                : buildSandboxSettings(['javascript'], { level, tables: OUTSIDE_TEST_TABLES }),
        });
        const eslint = await prepareEslint(sandbox.path);
        expect(
            await listLintFindings(eslint, sandbox.path, ['tests/source.js'], ['boundaries/dependencies']),
        ).toStrictEqual([]);
    },
);

test('at level all, a file may not import a test file, and the message says why', async () => {
    await using sandbox = await testdir({
        ...OUTSIDE_TEST_FILES,
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all', tables: OUTSIDE_TEST_TABLES }),
    });
    const eslint = await prepareEslint(sandbox.path);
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
                    'src/value.ts': VALUE_TYPE_SOURCE,
                    'tests/value.ts': VALUE_TYPE_SOURCE,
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
    const eslint = await prepareEslint(sandbox.path);
    for (const row of files) {
        expect(await listLintFindings(eslint, sandbox.path, [row.path], ['boundaries/dependencies'])).toStrictEqual(
            row.rejected ? [{ file: row.path, rule: 'boundaries/dependencies', line: 1 }] : [],
        );
    }
});
