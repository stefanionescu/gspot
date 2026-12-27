import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { validateRuntimeVersion } from '#cli/system/package/runtime.ts';

const STARTUP = join(REPOSITORY_ROOT, 'tests/setup/programs/processes/startup.ts');

test('an unsupported runtime honors JSON before loading commands', async () => {
    await using sandbox = await testdir();
    const message = validateRuntimeVersion({ node: '0.0.0' });
    const command = [process.execPath, STARTUP, 'version', CLI_BIN, 'check', '--json'];
    const result = await spawnCommand(command, { cwd: sandbox.path });
    expect(result.code).toBe(2);
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toStrictEqual({
        version: cliPackage.version,
        exitCode: 2,
        notes: [],
        error: 'runtime',
        message,
    });
});

test.each(['rejection', 'exception'])('a startup %s exits once with the verbose JSON error', async (failure) => {
    await using sandbox = await testdir();
    const result = await spawnCommand([process.execPath, STARTUP, failure, CLI_BIN, 'check', '--json', '--verbose'], {
        cwd: sandbox.path,
    });
    expect(result.code).toBe(2);
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toMatchObject({
        version: cliPackage.version,
        exitCode: 2,
        error: 'unexpected',
        message: expect.stringContaining(cliPackage.bugs.url) as string,
        stack: expect.stringContaining('Startup failed.') as string,
    });
});
