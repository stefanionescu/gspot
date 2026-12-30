import { tmpdir } from 'node:os';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { join, parse } from 'node:path';
import { createFileTree } from 'testdirs';
import { readFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { readGitSetting } from '#cli/repository/git/run.ts';
import { installTools } from '#cli/tools/installers/install.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { getTool, listDistinctTools } from '#cli/manifests/tools.ts';
import { GSPOT_PATHS, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { fakeCommands, fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import { fakeNpmTool, buildToolLockfiles, fakeToolExecutables, prepareLockedSandbox } from '#tests/setup/cli/tools.ts';

async function runBunInstall(root: string, installPackages: () => Promise<void>, damagedTool?: string) {
    using session = await openSession(root);
    await createFileTree(root, buildToolLockfiles(session.toolConfigurations));
    using _lookup = fakeExecutableLookup((name) => (name === 'node' ? undefined : null));
    let installs = 0;
    using _commands = fakeCommands(undefined, async (command) => {
        if (parse(command[0] ?? '').name === damagedTool)
            return { code: 1, stdout: '', stderr: 'damaged', end: 'exited', duration: 1 };
        if (!command.includes('install')) return { code: 0, stdout: '1.4.2\n', stderr: '', end: 'exited', duration: 1 };
        installs += 1;
        if (installs > 1) await installPackages();
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    const result = await installTools(session, { rerun: GSPOT_INSTALL });
    return { result, installs };
}

const BUN_SANDBOX = {
    'gspot.toml': buildSandboxSettings(['bash']),
    'entry.sh': 'echo example\n',
    'package.json': '{"private":true,"packageManager":"bun@1.4.2"}',
};

test('a tool that fails its inspection installs again in a fresh node_modules folder', async () => {
    await using sandbox = await createGitSandbox({
        ...BUN_SANDBOX,
        [`${GSPOT_PATHS.nodeModules}/stale.txt`]: 'stale',
    });
    const stale = join(sandbox.path, GSPOT_PATHS.nodeModules, 'stale.txt');
    const seen: boolean[] = [];
    const { result } = await runBunInstall(sandbox.path, async () => {
        seen.push(existsSync(stale));
        await fakeNpmTool(sandbox.path, 'prettier');
    });
    expect(seen).toStrictEqual([false]);
    expect(result.missing.filter((line) => line.startsWith('prettier '))).toStrictEqual([]);
});

test('a tool that cannot start fails its inspection, though its package names the pin', async () => {
    await using sandbox = await createGitSandbox(BUN_SANDBOX);
    await fakeNpmTool(sandbox.path, 'prettier');
    const { result } = await runBunInstall(
        sandbox.path,
        async () => {
            await fakeNpmTool(sandbox.path, 'prettier');
        },
        'prettier',
    );
    using session = await openSession(sandbox.path);
    const prettier = getTool(session.toolConfigurations, 'prettier');
    const named = result.missing.filter((line) => line.startsWith(`prettier ${String(prettier.version)} `));
    expect(named).toStrictEqual([expect.stringContaining('damaged') as string]);
});

test('a failed mise install stops the install after the npm tool project, which installs beside it', async () => {
    await using sandbox = await createGitSandbox(BUN_SANDBOX);
    using session = await prepareLockedSandbox(sandbox.path);
    const programs = new Map([['mise', join(tmpdir(), 'test-tools', 'mise')]]);
    using _lookup = fakeExecutableLookup((name) => (name === 'node' ? undefined : (programs.get(name) ?? null)));
    const installs: string[][] = [];
    using _commands = fakeCommands(undefined, (command) => {
        if (command[1] === 'install')
            return Promise.resolve({ code: 1, stdout: '', stderr: 'mise failed', end: 'exited', duration: 1 });
        if (command.includes('install')) installs.push([...command]);
        return Promise.resolve({ code: 0, stdout: '1.4.2\n', stderr: '', end: 'exited', duration: 1 });
    });
    const input = { rerun: GSPOT_INSTALL };
    const error = await captureRejection(installTools(session, input));
    expect(error.message).toContain('mise failed');
    expect(
        installs.map((command) => command.slice(command.indexOf('--') + 1, command.indexOf('--') + 3)),
    ).toStrictEqual([['bun', 'install']]);
});

test.each([
    { foreign: true, case: 'and the project owns its hooks' },
    { foreign: false, case: 'and the project has no hooks' },
])('a second install runs no package manager when tools are ready $case', async ({ foreign }) => {
    const hook = '.husky/pre-commit';
    const script = 'echo custom\n';
    await using sandbox = await createGitSandbox({
        ...BUN_SANDBOX,
        ...(foreign && {
            'gspot.toml': buildSandboxSettings(['bash'], { tables: '[hooks]\nenabled = true\n' }),
            [hook]: script,
        }),
    });
    if (foreign) runGitStep(sandbox.path, ['config', 'core.hooksPath', '.husky']);
    using session = await prepareLockedSandbox(sandbox.path);
    const tools = listDistinctTools(session.toolConfigurations);
    const installs: string[][] = [];
    using _commands = fakeCommands('mise', async (command) => {
        if (command.includes('install')) {
            installs.push([...command]);
            for (const tool of tools)
                if (tool.installers['npm'] !== undefined) await fakeNpmTool(sandbox.path, tool.name);
        }
        return { code: 0, stdout: '1.4.2\n', stderr: '', end: 'exited', duration: 1 };
    });
    using _executables = fakeToolExecutables(
        tools.filter((tool) => tool.installers.mise !== undefined).map(({ name }) => name),
    );
    const input = { rerun: GSPOT_INSTALL };
    await installTools(session, input);
    expect(installs).toHaveLength(1);
    using fresh = await openSession(sandbox.path);
    const second = await installTools(fresh, input);
    expect(second.installed).toStrictEqual([]);
    expect(second.steps.some((command) => command.includes('install'))).toBe(false);
    expect(second.notes.some((note) => note.includes('.husky'))).toBe(foreign);
    expect(await readGitSetting(sandbox.path, 'core.hooksPath')).toBe(foreign ? '.husky' : undefined);
    const path = join(sandbox.path, hook);
    expect(existsSync(path) ? await readFile(path, 'utf8') : undefined).toBe(foreign ? script : undefined);
    expect(installs).toHaveLength(1);
    expect(second.missing).toStrictEqual([]);
});
