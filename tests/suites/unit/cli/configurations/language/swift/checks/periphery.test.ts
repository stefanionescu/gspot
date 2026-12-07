import { test, expect } from 'bun:test';
import { isMacos } from '#tests/setup/system/platform.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { prepareSwiftCheck } from '#tests/setup/cli/swift.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test.skipIf(!isMacos)('swift/periphery skips when the build fails', async () => {
    await using sandbox = await createGitSandbox({});
    await using prepared = await prepareSwiftCheck(sandbox, 'swift/periphery');
    using run = fakeCommands().mockResolvedValue({ code: 1, stdout: '', stderr: '', end: 'exited', duration: 1 });
    const reportSession = prepared.session;
    const { report } = await runSandboxChecks(reportSession, { only: ['swift/periphery'] });
    expect(report.checks).toMatchObject([
        { check: 'swift/periphery', status: 'skipped', note: expect.any(String) as string },
    ]);
    expect(run.mock.calls.filter(([command]) => command.includes('scan'))).toStrictEqual([]);
});
