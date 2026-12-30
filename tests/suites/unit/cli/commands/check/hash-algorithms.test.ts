import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { pushOutputSchema } from '#tests/schemas/setup.ts';
import { runGspot, parseRunResult } from '#tests/setup/cli/commands.ts';
import { commitAll, runGitStep, readHeadCommit } from '#tests/setup/system/git.ts';
import { REPORTING_CHECK, buildSandboxSettings } from '#tests/setup/cli/settings.ts';

test.each(['sha1', 'sha256'])(
    'staged and push checks report only the changed file in a %s repository',
    async (format) => {
        const files = {
            'gspot.toml': buildSandboxSettings([], {
                tables: stringify({
                    command_check: [
                        {
                            ...REPORTING_CHECK,
                            id: 'sandbox/report',
                            paths: ['src/**'],
                            stage: 'push',
                        },
                    ],
                }),
            }),
            'src/kept.ts': 'export {};\n',
        };
        await using sandbox = await testdir(files);

        runGitStep(sandbox.path, ['init', '-q', `--object-format=${format}`]);
        const base = commitAll(sandbox.path, 'base');
        await writeFile(join(sandbox.path, 'src/changed.ts'), 'export const changed = 1;\n');
        runGitStep(sandbox.path, ['add', 'src/changed.ts']);
        const staged = parseRunResult(
            await runGspot(sandbox.path, ['check', '--only', 'sandbox/report', '--staged', '--json']),
        );
        runGitStep(sandbox.path, ['commit', '-qm', 'change']);
        const head = readHeadCommit(sandbox.path)!;
        runGitStep(sandbox.path, ['update-ref', 'refs/remotes/origin/main', base]);
        const pushed = await runGspot(
            sandbox.path,
            ['check', '--hook', 'pre-push', '--only', 'sandbox/report', '--json', '--', 'origin'],
            {},
            { stdin: `refs/heads/main ${head} refs/heads/main ${base}\n` },
        );
        const pushReport = pushOutputSchema.parse(JSON.parse(pushed.stdout));
        const expected = [
            { check: 'sandbox/report', scope: '', status: 'failed', findings: [{ message: 'src/changed.ts' }] },
        ];
        expect(staged.code).toBe(1);
        expect(staged.report.checks).toMatchObject(expected);
        expect(pushed.code).toBe(1);
        expect(pushReport.revisions).toMatchObject([{ report: { exitCode: 1, checks: expected } }]);
    },
);
