import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { pushOutputSchema } from '#tests/schemas/setup.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { commitAll, runGitStep, readHeadCommit } from '#tests/setup/system/git.ts';

async function runChangeChecks(format: 'sha1' | 'sha256'): Promise<unknown> {
    const files = {
        'gspot.toml': buildSandboxSettings([], {
            tables: stringify({
                command_check: [
                    {
                        id: 'sandbox/report',
                        command: [
                            process.execPath,
                            join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts'),
                            '--line',
                            '{file}',
                            '--exit',
                            '1',
                        ],
                        paths: ['src/**'],
                        stage: 'push',
                        output: { format: 'regex', pattern: '(?<message>.+)' },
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
    const output = await runGspot(sandbox.path, ['check', '--only', 'sandbox/report', '--staged', '--json']);
    const staged = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };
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
    return {
        staged: [
            staged.code,
            staged.report.checks.map((check) => [check.status, check.findings.map((finding) => finding.message)]),
        ],
        pushed: [
            pushed.code,
            pushReport.revisions.map((revision) => revision.report.checks.map((result) => result.status)),
        ],
    };
}

test('SHA-256 object names give the staged and push checks the results of SHA-1 names', async () => {
    const expected = await runChangeChecks('sha1');
    expect(expected).toStrictEqual({ staged: [1, [['failed', ['src/changed.ts']]]], pushed: [1, [['failed']]] });
    expect(await runChangeChecks('sha256')).toStrictEqual(expected);
});
