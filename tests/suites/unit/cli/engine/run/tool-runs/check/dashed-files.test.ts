import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { compareText } from '#cli/system/text/order.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { FILE_LINE_PATTERN } from '#tests/config/engine/run.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test.each(['{file}', '{files}'])(
    '%s keeps filenames beginning with a dash out of tool options',
    async (placeholder) => {
        const command = [
            process.execPath,
            join(REPOSITORY_ROOT, 'tests/setup/programs/checks/search.ts'),
            '--text',
            'invalid',
            '--report',
            'message',
            '--message',
            'Check this file.',
            '--',
            placeholder,
        ];
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([], {
                tables: stringify({
                    command_check: [
                        {
                            id: 'project/dashed-files',
                            command,
                            paths: ['*.sh', '*.mjs'],
                            stage: 'commit',
                            output: {
                                format: 'regex',
                                pattern: FILE_LINE_PATTERN,
                            },
                        },
                    ],
                }),
            }),
            '-f.sh': 'invalid',
            '--config=x.mjs': 'invalid',
        });
        const result = await runSandboxChecks(sandbox.path, { only: ['project/dashed-files'] });
        expect(result.report.exitCode).toBe(1);
        expect(result.report.checks).toMatchObject([{ status: 'failed', fileCount: 2 }]);
        expect(
            result.report.checks.flatMap(({ findings }) => findings.map(({ file }) => file)).toSorted(compareText),
        ).toStrictEqual(['--config=x.mjs', '-f.sh']);
    },
);
