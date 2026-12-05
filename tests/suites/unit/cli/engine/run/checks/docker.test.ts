import { join } from 'node:path';
import { test, expect } from 'bun:test';
import type { TestdirResult } from 'testdirs';
import { mkdir, symlink } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { DOCKER_DAEMON_NOTE } from '#cli/config/engine.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { TOOL_ENVIRONMENT } from '#cli/config/tools/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { buildProcessResult } from '#tests/setup/system/processes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { fakeCommands, fakeExecutableLookup } from '#tests/setup/system/fakes.ts';

/**
Create a repository whose nginx/syntax check runs in Docker.
*/
async function createNginxSandbox(): Promise<TestdirResult> {
    return await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['nginx']),
        'nginx.conf': 'events {}',
    });
}

test('Docker checks run docker info with the tool environment and report an unavailable daemon before running', async () => {
    await using sandbox = await createNginxSandbox();
    using resources = new DisposableStack();
    const session = resources.use(await openSession(sandbox.path));
    resources.use(fakeToolExecutables(['docker']));
    using run = fakeCommands('docker', () =>
        Promise.resolve(buildProcessResult({ code: 1, stderr: 'Cannot connect to Docker.' })),
    );
    const result = await runChecks(session, buildRunOptions({ only: ['nginx/syntax'] }));
    expect(result.report.checks).toMatchObject([
        { check: 'nginx/syntax', status: 'missing', note: DOCKER_DAEMON_NOTE },
    ]);
    expect(run.mock.calls.map(([command, options]) => ({ command: command.slice(1), env: options.env }))).toMatchObject(
        [{ command: ['info'], env: TOOL_ENVIRONMENT }],
    );
});

test('a Docker check without the docker program is missing before any process runs', async () => {
    await using sandbox = await createNginxSandbox();
    using _lookup = fakeExecutableLookup((name) => (name === 'docker' ? null : undefined));
    using run = fakeCommands();
    const result = await runChecks(await openSession(sandbox.path), buildRunOptions({ only: ['nginx/syntax'] }));
    expect(result.report.checks).toMatchObject([{ check: 'nginx/syntax', status: 'missing' }]);
    expect(run).not.toHaveBeenCalled();
});

// Windows looks up docker.exe, and it makes a link only in developer mode.
test.skipIf(isWindows)('a Docker lookup that throws ends its own check as an error, not the run', async () => {
    await using sandbox = await createGitSandbox({
        '.gitignore': 'node_modules/\n',
        'gspot.toml': buildSandboxSettings(['nginx']),
        'nginx.conf': 'events {}',
    });
    await mkdir(join(sandbox.path, 'node_modules/.bin'), { recursive: true });
    await symlink('docker', join(sandbox.path, 'node_modules/.bin/docker'));
    const result = await runChecks(await openSession(sandbox.path), buildRunOptions({ only: ['nginx/syntax'] }));
    expect(result.report.checks).toMatchObject([{ check: 'nginx/syntax', status: 'error' }]);
});

test('a canceled docker info cancels the check', async () => {
    await using sandbox = await createNginxSandbox();
    using resources = new DisposableStack();
    const session = resources.use(await openSession(sandbox.path));
    resources.use(fakeToolExecutables(['docker']));
    const controller = new AbortController();
    session.cancelSignal = controller.signal;
    using _run = fakeCommands('docker', () => {
        controller.abort(130);
        return Promise.resolve(buildProcessResult({ end: 'canceled', code: 130 }));
    });
    const result = await runChecks(session, buildRunOptions({ only: ['nginx/syntax'] }));
    expect(result.report.checks).toMatchObject([{ check: 'nginx/syntax', status: 'canceled' }]);
});
