import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { listMisePins } from '#cli/tools/pins.ts';
import { openSession } from '#cli/engine/session.ts';
import { readFile, writeFile } from 'node:fs/promises';
import type { MiseProject } from '#tests/types/setup.ts';
import { parse, stringify } from '@decimalturn/toml-patch';
import { listHostCheckTools } from '#cli/engine/plan/tools.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { installMiseTools } from '#cli/tools/installers/mise.ts';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { GSPOT_PATHS, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { PREVIOUS_MISE_LOCKFILE } from '#tests/config/tools/installers.ts';
import type { Session, MiseToolPin, ToolInstall } from '#cli/types/tools.ts';
import { fakeCommands, fakeExecutableLookup } from '#tests/setup/system/fakes.ts';

/**
Write the settings and an earlier mise lockfile into the sandbox, open a session on it, and build its tool install.
*/
async function buildRelockInstall(root: string): Promise<{ session: Session; install: ToolInstall }> {
    await createFileTree(root, {
        'gspot.toml': buildSandboxSettings(['spelling']),
        [GSPOT_PATHS.miseLockfile]: PREVIOUS_MISE_LOCKFILE,
    });
    const session = await openSession(root);
    const install = await buildToolInstall(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    return { session, install };
}

test('mise lock that leaves a platform without a download URL is refused and keeps the previous lock', async () => {
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? '/tools/mise' : undefined));
    await using sandbox = await createGitSandbox({});
    const { session, install } = await buildRelockInstall(sandbox.path);
    using _commands = fakeCommands('mise', async (command, options) => {
        if (command[1] === 'lock') {
            const project = parse(await readFile(join(options.cwd, 'mise.toml'), 'utf8')) as MiseProject;
            const sections = Object.keys(project.tools).map((name) => {
                const key = /^[\w-]+$/u.test(name) ? name : JSON.stringify(name);
                return `[[tools.${key}]]\nversion = "1.0.0"\n\n[tools.${key}."platforms.linux-x64"]\nchecksum = "sha256:${'a'.repeat(64)}"\n`;
            });
            await writeFile(join(options.cwd, 'mise.lock'), sections.join('\n'));
        }
        return {
            code: 0,
            stdout: 'locked\n',
            stderr: 'WARN skipped tool after rate limit',
            end: 'exited',
            duration: 1,
        };
    });
    const error = await captureRejection(installMiseTools(install));
    const pins = listMisePins(session.toolConfigurations)
        .map((pin) => `${pin.name} ${pin.version}`)
        .join(', ');
    expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
    for (const value of [pins, 'locked', 'WARN skipped tool after rate limit', 'GITHUB_TOKEN'])
        expect(error.message).toContain(value);
    expect(install.steps.filter((command) => command[1] === 'install')).toStrictEqual([]);
    expect(await readFile(join(sandbox.path, GSPOT_PATHS.miseLockfile), 'utf8')).toBe(PREVIOUS_MISE_LOCKFILE);
});

test('mise refuses a platform with no audited checksum and keeps the previous lock', async () => {
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? '/tools/mise' : undefined));
    await using sandbox = await createGitSandbox({});
    const { session, install } = await buildRelockInstall(sandbox.path);
    const [pin] = listMisePins(session.toolConfigurations) as [MiseToolPin];
    const lockfile = stringify({
        tools: {
            [pin.name]: [
                {
                    version: pin.version,
                    'platforms.linux-riscv64': {
                        url: 'https://github.com/example/tool/releases/download/v1.0.0/tool.zip',
                    },
                },
            ],
        },
    });
    using _commands = fakeCommands('mise', async (command, options) => {
        if (command[1] === 'lock') await writeFile(join(options.cwd, 'mise.lock'), lockfile);
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    const error = await captureRejection(installMiseTools(install));
    expect(error.name).toBe('Error');
    expect(error.message).toContain(pin.name);
    expect(error.message).toContain('linux-riscv64');
    expect(install.steps.filter((command) => command[1] === 'install')).toStrictEqual([]);
    expect(await readFile(join(sandbox.path, GSPOT_PATHS.miseLockfile), 'utf8')).toBe(PREVIOUS_MISE_LOCKFILE);
});

test('a mise lock that a signal stops names the signal in place of an exit code', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['spelling']) });
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    using _commands = fakeCommands('mise', (command) =>
        Promise.resolve({
            code: 0,
            stdout: '',
            stderr: '',
            end: 'exited',
            duration: 1,
            ...(command[1] === 'lock' && { code: 1, signal: 'SIGKILL' }),
        }),
    );
    const { message } = await captureRejection(installMiseTools(install));
    expect(message).toContain('failed (stopped by SIGKILL)');
    expect(message).not.toContain('exit 1');
});
