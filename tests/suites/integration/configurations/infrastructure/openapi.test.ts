import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { copyFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { OPENAPI_DOCUMENT_SETTINGS } from '#tests/config/setup/configurations.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { OPENAPI_CASES, OPENAPI_SANDBOX } from '#tests/config/integration/infrastructure.ts';
import { spawnGspot, parseRunResult, listFindingRows, parsePassingReport } from '#tests/setup/cli/commands.ts';

const installedSandbox = createSharedSandbox(OPENAPI_SANDBOX);

test.each([...OPENAPI_CASES])('$check reports $expected.rule and passes after the fix', async (sample) => {
    await assertCheckSample(installedSandbox(), sample, runCheckOnChanges);
});

test('openapi/stale-document reports a document that differs from what its command writes, and passes once they match', async () => {
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['openapi'], {
                tables: OPENAPI_DOCUMENT_SETTINGS,
            }),
            'generate.ts': "import { copyFileSync } from 'node:fs';\ncopyFileSync('source.json', 'openapi.json');\n",
            'source.json': '{"openapi":"3.1.0","paths":{"/health":{},"/orders":{}}}\n',
            'openapi.json': '{"openapi":"3.1.0","paths":{"/health":{}}}\n',
        },
        { commit: true },
    );
    const stale = parseRunResult(
        await spawnGspot(sandbox.path, ['check', '--only', 'openapi/stale-document', '--json']),
    );
    expect(stale.code, stale.stdout + stale.stderr).toBe(1);
    expect(listFindingRows(stale.report)).toStrictEqual([{ file: 'openapi.json', line: 1, rule: 'stale' }]);
    await copyFile(join(sandbox.path, 'source.json'), join(sandbox.path, 'openapi.json'));
    const fresh = await spawnGspot(sandbox.path, ['check', '--only', 'openapi/stale-document', '--json']);
    expect(parsePassingReport(fresh).checks).toMatchObject([{ check: 'openapi/stale-document', scope: '' }]);
});
