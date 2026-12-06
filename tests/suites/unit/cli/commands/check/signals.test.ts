import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CANCELLATION_REPORT_CASES } from '#tests/config/commands/check.ts';
import { spawnChild, waitForExit, waitForFile } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT, CHILD_TIMEOUT_SECONDS } from '#tests/config/setup/programs.ts';

test.skipIf(isWindows).each(CANCELLATION_REPORT_CASES)(
    'check passes $signal to a running tool and reports the run as canceled in $format',
    async ({ signal, format }) => {
        const command = [
            process.execPath,
            join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts'),
            '--mark',
            'started.pid',
            '--wait',
        ];
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([], {
                tables: stringify({
                    command_check: [
                        {
                            id: 'project/slow',
                            stage: 'commit',
                            paths: ['source.txt'],
                            command,
                        },
                    ],
                }),
            }),
            'source.txt': 'input\n',
        });

        await using capture = spawnChild(
            [
                process.execPath,
                join(REPOSITORY_ROOT, 'tests/setup/programs/processes/cli.ts'),
                'check',
                '--only',
                'project/slow',
                ...(format === 'json' ? ['--json'] : []),
            ],
            {
                cwd: sandbox.path,
                timeoutSeconds: CHILD_TIMEOUT_SECONDS,
                env: GSPOT_ENVIRONMENT,
            },
        );
        const { child } = capture;
        const started = join(sandbox.path, 'started.pid');
        expect(await waitForFile(started)).toBe(true);
        const toolPid = Number(await readFile(started, 'utf8'));
        child.kill(signal);
        const exitCode = signal === 'SIGINT' ? 130 : 143;
        expect(await child.exited, await capture.stderr).toBe(exitCode);
        if (format === 'json') {
            const report = runReportSchema.parse(JSON.parse(await capture.stdout));
            expect(report.exitCode).toBe(exitCode);
            expect(report.checks).toMatchObject([{ check: 'project/slow', status: 'canceled' }]);
        } else {
            expect(await capture.stdout).toMatch(/^canceled +project\/slow\b/mu);
        }
        await waitForExit(toolPid);
    },
);
