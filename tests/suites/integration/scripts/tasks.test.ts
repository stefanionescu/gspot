import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { spawnBlockingCommand } from '#tests/setup/system/processes.ts';
import { readCallRecords, writeProgramCommand } from '#tests/setup/system/programs.ts';

test.each([
    { deploy: 0, ping: 0 },
    { deploy: 0, ping: 5 },
    { deploy: 3, ping: 0 },
])('a deployment with status $deploy and indexing with status $ping stay distinct', async ({ deploy, ping }) => {
    await using sandbox = await testdir();
    const log = join(sandbox.path, 'calls');
    for (const [name, code] of [
        ['wrangler', deploy],
        ['bun', ping],
    ] as const)
        await writeProgramCommand(sandbox.path, name, 'fakes/tool', '--record', log, '--exit', String(code), '--');
    const bash = Bun.which('bash');
    if (bash === null) throw new Error('The task tests need Bash.');
    const result = spawnBlockingCommand([bash, join(REPOSITORY_ROOT, '.mise/tasks/docs/deploy')], {
        cwd: sandbox.path,
        env: { PATH: sandbox.path, BASH_ENV: undefined },
    });
    expect(result.code, result.stderr).toBe(deploy);
    const records = await readCallRecords(log);
    const calls = records.map((call) => call.arguments);
    expect(calls).toStrictEqual(deploy === 0 ? [['deploy'], ['scripts/indexnow.ts']] : [['deploy']]);
    expect(result.stderr.includes('IndexNow ping failed')).toBe(ping !== 0);
});
