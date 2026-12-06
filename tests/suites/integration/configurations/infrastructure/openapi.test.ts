import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { copyFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { CLI_BIN, listFindingRows } from '#tests/setup/cli/commands.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { OPENAPI_CASES, OPENAPI_SANDBOX } from '#tests/config/integration/infrastructure.ts';

const installedSandbox = createSharedSandbox(OPENAPI_SANDBOX);

test.each([...OPENAPI_CASES])('$check reports $expected.rule and passes after the fix', async (sample) => {
    const failedOutput = await runCheckOnChanges(installedSandbox(), sample);
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(failed.report.checks.flatMap(({ findings }) => findings)).toMatchObject([sample.expected]);
    const passedOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', sample.check, '--json'], {
        cwd: installedSandbox().root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const passed = { ...passedOutput, report: runReportSchema.parse(JSON.parse(passedOutput.stdout)) };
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
    const staleOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'openapi/stale-document', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    const stale = { ...staleOutput, report: runReportSchema.parse(JSON.parse(staleOutput.stdout)) };
    expect(stale.code, stale.stdout + stale.stderr).toBe(1);
    expect(listFindingRows(stale.report)).toStrictEqual([{ file: 'openapi.json', line: 1, rule: 'stale' }]);
    await copyFile(join(sandbox.path, 'source.json'), join(sandbox.path, 'openapi.json'));
    const fresh = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'openapi/stale-document', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(fresh.code, fresh.stdout + fresh.stderr).toBe(0);
});
