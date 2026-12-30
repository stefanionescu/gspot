import { test, expect } from 'bun:test';
import { testdir, createFileTree } from 'testdirs';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { prepareEslint, listLintFindings } from '#tests/setup/eslint/lint.ts';
import { STABLE_CLIENT, UNSTABLE_CLIENT_SAMPLE } from '#tests/config/configurations/library/tanstack-query.ts';

test('TanStack Query reports a new client on each render and accepts module and state clients', async () => {
    const { files, expected } = UNSTABLE_CLIENT_SAMPLE;
    await using sandbox = await testdir({
        ...files,
        'gspot.toml': buildSandboxSettings(['tanstack-query']),
        'package.json': '{"private":true,"type":"module"}\n',
    });

    const eslint = await prepareEslint(sandbox.path);
    const paths = Object.keys(files);
    const rules = ['@tanstack/query/stable-query-client'];
    expect(await listLintFindings(eslint, sandbox.path, paths, rules)).toStrictEqual([...expected]);
    await createFileTree(sandbox.path, STABLE_CLIENT);
    expect(await listLintFindings(eslint, sandbox.path, paths, rules)).toStrictEqual([]);
});
