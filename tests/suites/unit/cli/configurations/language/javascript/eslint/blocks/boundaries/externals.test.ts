import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { prepareEslint, listLintFindings } from '#tests/setup/eslint/lint.ts';
import { IMPORT_RULE_FILES, IMPORT_RULE_TABLES } from '#tests/config/configurations/language/javascript/boundaries.ts';

test('an import of a javascript.externals specifier that resolves to a file passes its import rule, and other specifiers of that file are reported', async () => {
    const tables = `${IMPORT_RULE_TABLES.root}\n[javascript]\nexternals = { value = ["#host/*"], reason = "The host supplies this module." }\n`;
    await using sandbox = await testdir({
        ...IMPORT_RULE_FILES,
        'package.json':
            '{"private":true,"type":"module","imports":{"#host/value":"./storage/value.ts","#own/value":"./storage/value.ts"}}\n',
        'gspot.toml': buildSandboxSettings(['typescript'], { tables }),
        'app/source.ts':
            "import { value } from '#host/value';\nimport { value as own } from '#own/value';\nexport const result = value + own;\n",
    });
    const eslint = await prepareEslint(sandbox.path);
    expect(await listLintFindings(eslint, sandbox.path, ['app/source.ts'], ['boundaries/dependencies'])).toStrictEqual([
        { file: 'app/source.ts', rule: 'boundaries/dependencies', line: 2 },
    ]);
});
