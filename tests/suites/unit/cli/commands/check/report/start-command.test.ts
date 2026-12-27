import { testdir } from 'testdirs';
import { delimiter } from 'node:path';
import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { environment } from '#tests/setup/system/environment.ts';
import { NPM_GSPOT_PACKAGE } from '#tests/config/commands/check.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { listProgramPaths } from '#cli/system/processes/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { FAKE_TOOL, writeProgramCommand } from '#tests/setup/system/programs.ts';

const CHECK_ARGUMENTS = ['check', '--only', 'sandbox/finding'];

const FAILING_FILES = {
    'gspot.toml': buildSandboxSettings([], {
        tables: stringify({
            command_check: [
                {
                    id: 'sandbox/finding',
                    command: [...FAKE_TOOL, '--line', '{file}', '--exit', '1'],
                    paths: ['source.txt'],
                    stage: 'commit',
                    output: { format: 'regex', pattern: '(?<message>.+)' },
                },
            ],
        }),
    }),
    'source.txt': 'input\n',
};

const PATH_WITHOUT_GSPOT = (environment['PATH'] ?? '')
    .split(delimiter)
    .filter((folder) => listProgramPaths('gspot', folder)[0] === undefined)
    .join(delimiter);

test('a failed run in an npm repository names the start command when gspot is not on the PATH', async () => {
    await using sandbox = await createGitSandbox({ ...FAILING_FILES, 'package.json': NPM_GSPOT_PACKAGE });
    const result = await runGspot(sandbox.path, CHECK_ARGUMENTS, { PATH: PATH_WITHOUT_GSPOT });
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(result.stdout).toContain('note     To run the lines above, write npm exec --no -- gspot in place of gspot.');
});

test('a failed run in an npm repository adds no line when gspot is on the PATH', async () => {
    await using sandbox = await createGitSandbox({ ...FAILING_FILES, 'package.json': NPM_GSPOT_PACKAGE });
    await using programs = await testdir({});
    const folder = await writeProgramCommand(programs.path, 'bin/gspot', 'fakes/tool');
    const result = await runGspot(sandbox.path, CHECK_ARGUMENTS, {
        PATH: `${folder}${delimiter}${PATH_WITHOUT_GSPOT}`,
    });
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(result.stdout).not.toContain('in place of gspot');
});

test('a failed run in a mise repository names mise exec', async () => {
    await using failing = await createGitSandbox(FAILING_FILES);
    const failed = await runGspot(failing.path, CHECK_ARGUMENTS);
    expect(failed.stdout).toContain('write mise exec -- gspot in place of gspot.');
});
