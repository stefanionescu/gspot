import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { prepareEslint, listLintFindings } from '#tests/setup/eslint/lint.ts';
import { UNSTABLE_CLIENT_SAMPLE } from '#tests/config/configurations/library/tanstack-query.ts';

test('TanStack Query reports a QueryClient that a component creates, and not one at module level', async () => {
    const { files, expected } = UNSTABLE_CLIENT_SAMPLE;
    await using sandbox = await testdir({
        ...files,
        'gspot.toml': buildSandboxSettings(['tanstack-query']),
        'package.json': '{"private":true,"type":"module"}\n',
    });

    const eslint = await prepareEslint(sandbox.path);
    const rules = expected.map(({ rule }) => rule);
    expect(await listLintFindings(eslint, sandbox.path, Object.keys(files), rules)).toStrictEqual([...expected]);
});
