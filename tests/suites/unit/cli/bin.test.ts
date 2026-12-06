import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { validateRuntimeVersion } from '#cli/system/package/runtime.ts';

test('an unsupported runtime honors JSON before loading commands', async () => {
    await using sandbox = await testdir();
    const message = validateRuntimeVersion({ node: '0.0.0' });
    const command = [
        process.execPath,
        join(REPOSITORY_ROOT, 'tests/setup/programs/processes/node-version.ts'),
        '0.0.0',
        CLI_BIN,
        'check',
        '--json',
    ];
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
