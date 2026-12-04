import { parseArgs } from 'node:util';
import { buildSpawnEnvironment } from '#cli/system/environment.ts';
import { splitProgramArguments } from '#tests/setup/system/programs.ts';
import { FAKE_MISE_OPTIONS, MISE_EXEC_VARIABLE } from '#tests/config/setup/programs.ts';

const { own, call } = splitProgramArguments();
const { values } = parseArgs({ args: own, options: FAKE_MISE_OPTIONS });
if (call[0] === 'install') process.exitCode = Number(values['install-exit']);
else if (call[0] === 'exec') {
    // mise exec loads the variables of the mise config files, so the fake sets one for the command it runs.
    const command = Bun.spawn(call.slice(call.indexOf('--') + 1), {
        env: buildSpawnEnvironment({ [MISE_EXEC_VARIABLE]: '1' }),
        stdin: 'inherit',
        stdout: 'inherit',
        stderr: 'inherit',
    });
    process.exitCode = await command.exited;
}
