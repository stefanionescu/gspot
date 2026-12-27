import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { commitAll } from '#tests/setup/system/git.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CLI_BIN, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { linkInstalledModules } from '#tests/setup/sandboxes/node-modules.ts';

test('cloudflare/stale-types passes on the file that wrangler types writes, and reports it after a binding changes', async () => {
    using _environment = overrideEnvironment({ WRANGLER_SEND_METRICS: 'false' });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['cloudflare'], {
            tables: '[cloudflare]\ntypes_file = "cloudflare-env.d.ts"\n',
        }),
        'package.json': '{"private":true,"type":"module","devDependencies":{"wrangler":"0.0.0-test"}}',
        'wrangler.jsonc':
            '{"name":"offline-types","main":"worker.ts","compatibility_date":"2026-01-01","vars":{"GREETING":"hello"}}',
        'worker.ts': 'export default { fetch() { return new Response("Ready"); } };',
    });
    await linkInstalledModules(join(sandbox.path, 'node_modules'));
    const generated = await spawnCommand(
        [
            'node',
            join(sandbox.path, 'node_modules/wrangler/bin/wrangler.js'),
            'types',
            'cloudflare-env.d.ts',
            '--env-interface',
            'Env',
        ],
        { cwd: sandbox.path, env: { WRANGLER_SEND_METRICS: 'false' } },
    );
    expect(generated.code, generated.stdout + generated.stderr).toBe(0);
    commitAll(sandbox.path);
    const fresh = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'cloudflare/stale-types', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(parsePassingReport(fresh).checks).toMatchObject([{ check: 'cloudflare/stale-types', scope: '' }]);
    await writeFile(
        join(sandbox.path, 'wrangler.jsonc'),
        '{"name":"offline-types","main":"worker.ts","compatibility_date":"2026-01-01","vars":{"GREETING":"hello","NEW_BINDING":"changed"}}',
    );
    const staleOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'cloudflare/stale-types', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    const stale = { ...staleOutput, report: runReportSchema.parse(JSON.parse(staleOutput.stdout)) };
    expect(stale.code, stale.stdout + stale.stderr).toBe(1);
    expect(stale.report.checks.flatMap(({ findings }) => findings)).toMatchObject([
        {
            file: 'cloudflare-env.d.ts',
            line: 1,
            rule: 'stale',
            message: expect.stringContaining('wrangler types --env-interface Env') as string,
        },
    ]);
});
