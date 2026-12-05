import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { copyFile } from 'node:fs/promises';
import { runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { shareInstalledSandbox } from '#tests/setup/sandboxes/create.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { spawnCheck, listFindingRows, parseCheckReport } from '#tests/setup/cli/commands.ts';

const OPENAPI_DOCUMENT = `openapi: 3.1.0
info:
    title: Test
    version: 1.0.0
    description: The test service.
    contact:
        name: Owner
        url: https://example.test
servers:
    - url: https://example.test
tags:
    - name: health
paths:
    /health:
        get:
            operationId: readHealth
            description: Says the service is up.
            tags:
                - health
            responses:
                '204':
                    description: The service is up.
`;

const OPENAPI_SANDBOX = {
    configurations: ['openapi'],
    without: ['vitest'],
    files: {
        'package.json': '{"name":"example","private":true,"type":"module"}\n',
        'openapi.yaml': OPENAPI_DOCUMENT,
    },
} as const;

const OPENAPI_CASES = [
    {
        check: 'openapi/spectral',
        files: {
            'openapi.yaml': OPENAPI_DOCUMENT.replace('            operationId: readHealth\n', ''),
        },
        expected: { file: 'openapi.yaml', rule: 'operation-operationId', line: 15 },
    },
    {
        check: 'openapi/spectral',
        files: {
            'openapi.yaml': `${OPENAPI_DOCUMENT}components:
    securitySchemes:
        basic:
            type: http
            scheme: basic
`,
        },
        expected: { file: 'openapi.yaml', rule: 'owasp:api2:2023-no-http-basic' },
    },
] as const;

const installedSandbox = shareInstalledSandbox(OPENAPI_SANDBOX);

test.each([...OPENAPI_CASES])('$check reports $expected.rule and passes after the fix', async (sample) => {
    const failed = parseCheckReport(await runCheckOnChanges(installedSandbox(), sample));
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks.flatMap(({ findings }) => findings)).toMatchObject([sample.expected]);
    const passed = await spawnCheck(installedSandbox().root, [sample.check]);
    expect(passed.code, passed.stdout + passed.stderr).toBe(0);
    expect(passed.report.checks).toMatchObject([{ check: sample.check, status: 'passed', findings: [] }]);
});

test('openapi/stale-document reports a document that differs from what its command writes, and passes once they match', async () => {
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['openapi'], {
                tables: '[openapi]\ndocument = "openapi.json"\ngenerate_command = ["bun", "generate.ts"]\n',
            }),
            'generate.ts': "import { copyFileSync } from 'node:fs';\ncopyFileSync('source.json', 'openapi.json');\n",
            'source.json': '{"openapi":"3.1.0","paths":{"/health":{},"/orders":{}}}\n',
            'openapi.json': '{"openapi":"3.1.0","paths":{"/health":{}}}\n',
        },
        { commit: true },
    );
    const stale = await spawnCheck(sandbox.path, ['openapi/stale-document']);
    expect(stale.code, stale.stdout + stale.stderr).toBe(1);
    expect(listFindingRows(stale.report)).toStrictEqual([{ file: 'openapi.json', line: 1, rule: 'stale' }]);
    await copyFile(join(sandbox.path, 'source.json'), join(sandbox.path, 'openapi.json'));
    const fresh = await spawnCheck(sandbox.path, ['openapi/stale-document']);
    expect(fresh.code, fresh.stdout + fresh.stderr).toBe(0);
});
