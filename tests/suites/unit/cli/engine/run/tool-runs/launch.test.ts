import { test, expect } from 'bun:test';
import { join, delimiter } from 'node:path';
import { openSession } from '#cli/engine/session.ts';
import { getSessionTool } from '#cli/manifests/read.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { buildCheckSession } from '#cli/engine/run/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import { buildProgramCommand } from '#tests/setup/system/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { addToolFolders, findLaunchTools, runPooledToolProcess } from '#cli/engine/run/tool-runs/launch.ts';

test('a timed-out tool reports the configured time limit and the last output of the tool', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const session = buildCheckSession(await openSession(sandbox.path), CHECK_GENERATION);
    session.settings.tool_timeout_seconds = 0.5;
    const command = buildProgramCommand('fakes/tool', '--line', 'running test 3', '--wait');
    const { failure } = await runPooledToolProcess(session, command, { cwd: sandbox.path, name: 'waiting-tool' });
    expect(failure).toStrictEqual({ status: 'error', note: expect.stringContaining('0.5s') as string });
    expect(failure?.note).toEndWith('\nrunning test 3');
});

test('a missing executable is reported as missing rather than a check finding', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const session = buildCheckSession(await openSession(sandbox.path), CHECK_GENERATION);
    const { failure } = await runPooledToolProcess(session, [join(sandbox.path, 'absent-program')], {
        cwd: sandbox.path,
        name: 'absent-tool',
    });
    expect(failure?.status).toBe('missing');
    expect(failure?.note).toContain('absent-tool');
});

test('companion tool folders precede the existing PATH in declared order', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const session = buildCheckSession(await openSession(sandbox.path), CHECK_GENERATION);
    using _executables = fakeExecutableLookup((name) => (name === 'mise' ? null : join(sandbox.path, name, name)));
    const tool = getSessionTool(session, 'zsh');
    const found = await findLaunchTools(session, { tool, secondaryTools: ['zsh', 'openssl'], cwd: sandbox.path });
    const searchPath =
        'status' in found ? found.note : addToolFolders({ PATH: 'original-search-path' }, found.folders)['PATH'];
    expect(searchPath).toBe(
        [join(sandbox.path, 'zsh'), join(sandbox.path, 'openssl'), 'original-search-path'].join(delimiter),
    );
});
