import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { join, delimiter } from 'node:path';
import { stringify } from '@decimalturn/toml-patch';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { environment } from '#tests/setup/system/environment.ts';
import { NPM_GSPOT_PACKAGE } from '#tests/config/commands/check.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { listProgramPaths } from '#cli/system/processes/programs.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

const COMMAND = ['check', '--only', 'sandbox/finding'];

const FAKE_TOOL = [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts')];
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
    const result = await runGspot(sandbox.path, COMMAND, { PATH: PATH_WITHOUT_GSPOT });
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(result.stdout).toContain('note     To run the lines above, write npm exec --no -- gspot in place of gspot.');
});

test('a failed run in an npm repository adds no line when gspot is on the PATH', async () => {
    await using sandbox = await createGitSandbox({ ...FAILING_FILES, 'package.json': NPM_GSPOT_PACKAGE });
    await using programs = await testdir({});
    const folder = await writeProgramCommand(programs.path, 'bin/gspot', 'fakes/tool');
    const result = await runGspot(sandbox.path, COMMAND, { PATH: `${folder}${delimiter}${PATH_WITHOUT_GSPOT}` });
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(result.stdout).not.toContain('in place of gspot');
});

test('a failed run in a mise repository names mise exec', async () => {
    await using failing = await createGitSandbox(FAILING_FILES);
    const failed = await runGspot(failing.path, COMMAND);
    expect(failed.stdout).toContain('write mise exec -- gspot in place of gspot.');
});
