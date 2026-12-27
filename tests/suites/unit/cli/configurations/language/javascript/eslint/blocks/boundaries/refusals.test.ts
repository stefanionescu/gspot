import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { prepareEslint, listLintMessages, listLintFindings } from '#tests/setup/eslint/lint.ts';

import {
    IMPORT_RULE_FILES,
    QUOTED_RULE_TABLES,
    REFUSED_IMPORT_SAMPLE,
    BARE_FOLDER_RULE_FILES,
    BARE_FOLDER_RULE_TABLES,
    BARE_FOLDER_RULE_MESSAGE,
    BARE_FOLDER_SETTING_CASES,
} from '#tests/config/configurations/language/javascript/boundaries.ts';

test('each file holds one import rule, the tRPC category comes first, and a refused import names the rules, also one with template braces', async () => {
    await using sandbox = await testdir({
        ...IMPORT_RULE_FILES,
        'gspot.toml': buildSandboxSettings(['trpc', 'typescript'], {
            level: 'all',
            tables: REFUSED_IMPORT_SAMPLE.tables,
        }),
        'app/source.ts': "import type { Value } from '../storage/value.js';\nexport type Result = Value;\n",
        'storage/value.ts': 'export type Value = number;\n',
    });

    const eslint = await prepareEslint(sandbox.path);
    const messages = await listLintMessages(eslint, 'app/source.ts', 'boundaries/dependencies');
    expect(messages).toHaveLength(1);
    for (const text of REFUSED_IMPORT_SAMPLE.texts) expect(messages[0]).toContain(text);
});

test('an import rule path that names a folder owns the files under it, before a later rule for a subfolder', async () => {
    await using sandbox = await testdir({
        ...BARE_FOLDER_RULE_FILES,
        'gspot.toml': buildSandboxSettings(['typescript'], { tables: BARE_FOLDER_RULE_TABLES }),
    });

    const eslint = await prepareEslint(sandbox.path);
    expect(await listLintMessages(eslint, 'app/inner/source.ts', 'boundaries/dependencies')).toStrictEqual([
        BARE_FOLDER_RULE_MESSAGE,
    ]);
});

test.each([...BARE_FOLDER_SETTING_CASES])(
    'a $setting path that names a folder binds the files under it',
    async ({ configurations, level, tables, files }) => {
        await using sandbox = await testdir({
            ...files,
            'gspot.toml': buildSandboxSettings([...configurations], { level, tables }),
        });

        const eslint = await prepareEslint(sandbox.path);
        expect(
            await listLintFindings(eslint, sandbox.path, ['app/source.js'], ['boundaries/dependencies']),
        ).toStrictEqual([{ file: 'app/source.js', rule: 'boundaries/dependencies', line: 1 }]);
    },
);

test('an import message keeps the quotes in a rule name and closes the label', async () => {
    await using sandbox = await testdir({
        ...BARE_FOLDER_RULE_FILES,
        'gspot.toml': buildSandboxSettings(['typescript'], { tables: QUOTED_RULE_TABLES }),
    });

    const eslint = await prepareEslint(sandbox.path);
    const messages = await listLintMessages(eslint, 'app/inner/source.ts', 'boundaries/dependencies');
    expect(messages).toHaveLength(1);
    expect(messages[0]).toContain(String.raw`from rule "shared \"storage\"".`);
});
