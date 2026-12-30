import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { prepareEslint, listLintFindings } from '#tests/setup/eslint/lint.ts';

import {
    TYPED_JSDOC,
    UNTYPED_JSDOC,
    ROOT_PARAMETERS,
    JSDOC_PARAMETERS,
} from '#tests/config/configurations/language/javascript/plugins.ts';

test('a JavaScript doc comment needs its types, and a TypeScript one may not repeat them', async () => {
    await using sandbox = await testdir({
        'gspot.toml': buildSandboxSettings(['typescript'], { level: 'all' }),
        'package.json': '{"private":true,"type":"module"}\n',
        'tsconfig.json': '{"compilerOptions":{"strict":true,"noEmit":true},"include":["client.ts"]}\n',
        'client.ts': `${TYPED_JSDOC}export function measure(value: string): number { return value.length; }\n`,
        'client.js': `${UNTYPED_JSDOC}export function measure(value) { return value.length; }\n`,
    });
    const eslint = await prepareEslint(sandbox.path);
    const rules = ['jsdoc/no-types', 'jsdoc/require-param-type'];
    expect(await listLintFindings(eslint, sandbox.path, ['client.js', 'client.ts'], rules)).toStrictEqual([
        { file: 'client.js', rule: 'jsdoc/require-param-type', line: 3 },
        { file: 'client.ts', rule: 'jsdoc/no-types', line: 3 },
        { file: 'client.ts', rule: 'jsdoc/no-types', line: 4 },
    ]);
});

test('a doc comment leaves out the parameters that say enough, and a @param line names a parameter', async () => {
    await using sandbox = await testdir({
        'gspot.toml': buildSandboxSettings(['typescript'], { level: 'all' }),
        'package.json': '{"private":true,"type":"module"}\n',
        'tsconfig.json': '{"compilerOptions":{"strict":true,"noEmit":true},"include":["*.ts"]}\n',
        'measure.ts': JSDOC_PARAMETERS,
    });
    const eslint = await prepareEslint(sandbox.path);
    const rules = ['jsdoc/require-param', 'jsdoc/require-param-description', 'jsdoc/check-param-names'];
    expect(await listLintFindings(eslint, sandbox.path, ['measure.ts'], rules)).toStrictEqual([
        { file: 'measure.ts', rule: 'jsdoc/check-param-names', line: 11 },
    ]);
});

test('jsdoc/match-name reports the root0 placeholder and keeps a parameter named root', async () => {
    await using sandbox = await testdir({
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all' }),
        'package.json': '{"private":true,"type":"module"}\n',
        'source.js': ROOT_PARAMETERS,
    });

    const eslint = await prepareEslint(sandbox.path);
    expect(await listLintFindings(eslint, sandbox.path, ['source.js'], ['jsdoc/match-name'])).toStrictEqual([
        { file: 'source.js', rule: 'jsdoc/match-name', line: 11 },
    ]);
});
