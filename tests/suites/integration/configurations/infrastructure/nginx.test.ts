import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import type { Sandbox } from '#tests/types/setup.ts';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { runGspotInit } from '#tests/setup/sandboxes/create.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { hasLinuxDocker } from '#tests/setup/system/platform.ts';
import { getTool, findMissingBuild } from '#cli/manifests/tools.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { NGINX_SERVER, NGINX_SCOPE_TABLES, NGINX_INCLUDE_FILES } from '#tests/config/integration/infrastructure.ts';

const hasGixyBuild = findMissingBuild(getTool(readConfigurations().values(), 'gixy')) === undefined;

test.skipIf(!hasLinuxDocker())(
    'nginx/syntax follows include globs to the source line and tells invalid configuration from an unavailable image',
    async () => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['nginx'], { tables: NGINX_SCOPE_TABLES, level: 'all' }),
            ...NGINX_INCLUDE_FILES,
            'proxy/conf.d/server.conf': NGINX_SERVER.replace('listen 443 ssl;', 'invalid_directive on;'),
        });

        commitAll(sandbox.path);
        const command = [process.execPath, CLI_BIN, 'check', '--only', 'nginx/syntax', '--json', '--verbose'];
        const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
        const failed = await spawnCommand(command, options);
        expect(failed.code, failed.stdout + failed.stderr).toBe(1);
        const failedFindings = runReportSchema
            .parse(JSON.parse(failed.stdout))
            .checks.flatMap((check) => check.findings);
        expect(failedFindings).toMatchObject([
            {
                file: 'proxy/conf.d/server.conf',
                line: 2,
                rule: 'syntax',
                message: expect.stringContaining('invalid_directive') as string,
            },
        ]);
        await writeFile(join(sandbox.path, 'proxy/conf.d/server.conf'), NGINX_SERVER);
        const corrected = await spawnCommand(command, options);
        expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
        const report = runReportSchema.parse(JSON.parse(corrected.stdout));
        expect(report.checks).toMatchObject([
            { check: 'nginx/syntax', scope: '', status: 'skipped', fileCount: 0 },
            { check: 'nginx/syntax', scope: 'proxy', status: 'passed', fileCount: 3 },
        ]);
        expect(report.checks[1]!.files?.toSorted(compareText)).toStrictEqual([
            'proxy/conf.d/server.conf',
            'proxy/nginx.conf',
            'proxy/tls#local.conf',
        ]);
        await writeFile(
            join(sandbox.path, 'gspot.toml'),
            buildSandboxSettings(['nginx'], { tables: NGINX_SCOPE_TABLES, level: 'all' }).replaceAll(
                '1.29.3-alpine"',
                '1.29.3-alpine@"',
            ),
        );
        const unavailable = await spawnCommand(command, options);
        expect(unavailable.code, unavailable.stdout + unavailable.stderr).toBe(2);
        expect(runReportSchema.parse(JSON.parse(unavailable.stdout)).checks).toMatchObject([
            { check: 'nginx/syntax', scope: '', status: 'skipped', fileCount: 0 },
            { check: 'nginx/syntax', scope: 'proxy', status: 'error' },
        ]);
        await writeFile(
            join(sandbox.path, 'gspot.toml'),
            buildSandboxSettings(['nginx'], { tables: NGINX_SCOPE_TABLES, level: 'all' }),
        );
        const recovered = await spawnCommand(command, options);
        expect(recovered.code, recovered.stdout + recovered.stderr).toBe(0);
    },
);

test.skipIf(!hasGixyBuild)(
    'gixy reports a proxy_pass that a request can redirect (ssrf), and passes after the fix',
    async () => {
        await using sandbox = await createGitSandbox({
            'proxy/nginx.conf': `events {}
http {
    server_tokens off;
    server {
        listen 8080;
        location / {
            return 204;
        }
    }
}
`,
        });

        commitAll(sandbox.path);
        const gspot: Sandbox = {
            root: sandbox.path,
            run: async (cwd, commandArguments) =>
                await spawnCommand([process.execPath, CLI_BIN, ...commandArguments], {
                    cwd,
                    env: { ...GSPOT_ENVIRONMENT },
                }),
        };
        await runGspotInit(gspot, { configurations: ['nginx'], level: 'all' });
        const result = await runCheckOnChanges(gspot, {
            check: 'nginx/gixy',
            files: {
                'proxy/nginx.conf': `events {}
http {
    server_tokens off;
    server {
        listen 8080;
        location ~ /proxy/(.*) {
            proxy_pass http://$1;
        }
    }
}
`,
            },
        });
        expect([result.code, result.report.exitCode]).toStrictEqual([1, 1]);
        expect(result.report.checks).toMatchObject([
            { status: 'failed', findings: [{ file: 'proxy/nginx.conf', line: 7, rule: 'ssrf' }] },
        ]);
        const corrected = await gspot.run(sandbox.path, ['check', '--only', 'nginx/gixy', '--json']);
        expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
        const correctedChecks = runReportSchema.parse(JSON.parse(corrected.stdout)).checks;
        expect(correctedChecks).toMatchObject([{ check: 'nginx/gixy', status: 'passed', findings: [] }]);
    },
);
