import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { listHostCheckTools } from '#cli/engine/plan/tools.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runInstallStep, runRequiredInstallStep } from '#cli/tools/installers/steps.ts';

test.skipIf(isWindows)('an install step that a signal stops names the signal in place of an exit code', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    const command = [
        process.execPath,
        join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts'),
        '--signal',
        'SIGKILL',
    ];
    const error = await captureRejection(
        runRequiredInstallStep(install, command, { cwd: sandbox.path, step: 'installing', name: 'npm installation' }),
    );
    expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(error.message).toContain('SIGKILL');
});

test('an install step past tool_timeout_seconds stops and names the setting', async () => {
    // The pinned npm version spares the install a real npm --version, which can pass the one-second limit on a busy runner.
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: 'tool_timeout_seconds = 1\n' }),
        'package.json': '{"private":true,"packageManager":"npm@11.10.1"}',
    });
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    using _slow = fakeCommands('slow-tool', () =>
        Promise.resolve({ code: 1, stdout: '', stderr: '', end: 'timed-out', duration: 1 }),
    );
    const error = await captureRejection(runInstallStep(install, ['slow-tool'], { cwd: sandbox.path }));
    expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(error.message).toContain('(1s)');
    expect(error.message).toContain('gspot set tool_timeout_seconds');
});
