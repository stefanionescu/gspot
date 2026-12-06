import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('a check that reports a file of its own and the files that gspot writes keeps the findings outside the gspot files', async () => {
    const lines = [
        '.gspot/configurations/javascript/eslint/functions.mjs:1: A type error.',
        'eslint.config.mjs:1: A type error.',
        'source.txt:1: A type error.',
    ];
    const command = [
        process.execPath,
        join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts'),
        ...lines.flatMap((line) => ['--line', line]),
        '--exit',
        '1',
    ];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], {
            tables: stringify({
                command_check: [
                    {
                        id: 'project/types',
                        command,
                        paths: ['source.txt'],
                        stage: 'commit',
                        exit_codes: [1],
                        output: {
                            format: 'regex',
                            pattern: String.raw`^(?<file>.+):(?<line>\d+): (?<message>.+)$`,
                        },
                    },
                ],
            }),
        }),
        'source.txt': 'Input.\n',
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
    const result = await runSandboxChecks(sandbox.path, { only: ['project/types'] });
    expect(result.report.checks).toMatchObject([{ check: 'project/types', status: 'failed' }]);
    expect(result.report.checks[0]?.findings.map(({ file }) => file)).toStrictEqual(['source.txt']);
});
