import { join, dirname } from 'node:path';
import { createFileTree } from 'testdirs';
import { test, spyOn, expect } from 'bun:test';
import { listMisePins } from '#cli/tools/pins.ts';
import { existsSync, realpathSync } from 'node:fs';
import { openSession } from '#cli/engine/session.ts';
import { readFile, writeFile } from 'node:fs/promises';
import type { MiseProject } from '#tests/types/setup.ts';
import { parse, stringify } from '@decimalturn/toml-patch';
import { buildToolLockfiles } from '#tests/setup/cli/tools.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { REDACTED, NETWORK_ADVICE } from '#cli/config/tools/installers.ts';
import type { Session, MiseToolPin, ToolInstall } from '#cli/types/tools.ts';
import { GSPOT_SCAN, GSPOT_PATHS, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { fakeCommands, fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import { CHECKSUM_MISMATCH_LINES, CHECKSUM_MISMATCH_OUTPUT } from '#tests/config/setup/programs.ts';
import { installMiseTools, reinstallMiseTools, isMiseLockfileFresh } from '#cli/tools/installers/mise.ts';
import { GITHUB_TOKEN_MESSAGE, MISE_PROJECT_MESSAGE, CHECKSUM_MISMATCH_MESSAGE } from '#cli/config/tools/mise.ts';

async function prepareMiseInstall(session: Session): Promise<ToolInstall> {
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    const project = install.generated.files.find(({ path }) => path === GSPOT_PATHS.miseProject)!;
    await createFileTree(session.root, { [project.path]: project.content });
    return install;
}

test('mise installs tools of manual checks under a trust for that call, and not beside another mise config file', async () => {
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? '/tools/mise' : undefined));
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['spelling']),
        '.env.example': 'API_URL=https://example.com\n',
        'README.md': '# Example\n',
        'uv.lock': 'version = 1\n',
    });
    using session = await openSession(sandbox.path);
    session.configuredChecks = session.configuredChecks.map((planned) => ({
        ...planned,
        check: { ...planned.check, stage: 'manual' },
    }));
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    const project = install.generated.files.find(({ path }) => path === GSPOT_PATHS.miseProject)!;
    await createFileTree(sandbox.path, { [project.path]: project.content });
    const trusted = join(realpathSync(sandbox.path), GSPOT_PATHS.miseProject);
    using _environment = overrideEnvironment({ MISE_CEILING_PATHS: sandbox.path });
    const pins = listMisePins(session.toolConfigurations);
    const audited = new Map(pins.map((pin) => [pin.name, pin.checksums['linux-x64']]));
    using commands = fakeCommands('mise', async (command, options) => {
        if (command[1] === 'lock') {
            const project = parse(await readFile(join(options.cwd, 'mise.toml'), 'utf8')) as MiseProject;
            const tools = Object.fromEntries(
                Object.entries(project.tools).map(([name, version]) => [
                    name,
                    [
                        {
                            version: typeof version === 'string' ? version : version.version,
                            'platforms.linux-x64': {
                                url: 'https://github.com/example/tool/releases/download/v1.0.0/tool.zip',
                                checksum: audited.get(name),
                            },
                        },
                    ],
                ]),
            );
            await writeFile(join(options.cwd, 'mise.lock'), stringify({ tools }, { inlineTableStart: 3 }));
        }
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    await installMiseTools(install);
    const installs = [['mise', 'install', ...pins.map((pin) => pin.name)]];
    const locks = commands.mock.calls.filter(([command]) => command[1] === 'lock');
    expect(locks).toHaveLength(1);
    const lock = locks[0]![1];
    expect(lock.cwd).not.toBe(sandbox.path);
    expect(lock.env).toMatchObject({ MISE_TRUSTED_CONFIG_PATHS: lock.cwd, MISE_CEILING_PATHS: dirname(lock.cwd) });
    const runs = commands.mock.calls.filter(([command]) => command[1] === 'install');
    expect(runs.map(([command]) => command)).toStrictEqual(installs);
    expect(runs[0]![1].env).toMatchObject({ MISE_LOCKED: '1', MISE_TRUSTED_CONFIG_PATHS: trusted });
    const lockfile = await readFile(join(sandbox.path, GSPOT_PATHS.miseLockfile), 'utf8');
    expect(isMiseLockfileFresh(pins, lockfile)).toBe(true);
    await writeFile(join(sandbox.path, '.gspot/mise.local.toml'), '[env]\n');
    expect(await captureRejection(installMiseTools(install))).toMatchObject({
        code: 'install',
        message: MISE_PROJECT_MESSAGE.replace('<command>', () => GSPOT_INSTALL),
    });
    expect(install.steps.filter((command) => command[1] === 'install')).toStrictEqual(installs);
});

test('the refusal of a stray mise file in .gspot names the command of its run', async () => {
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? '/tools/mise' : undefined));
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['spelling']) });
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_SCAN });
    const project = install.generated.files.find(({ path }) => path === GSPOT_PATHS.miseProject)!;
    await createFileTree(sandbox.path, {
        [project.path]: project.content,
        [GSPOT_PATHS.miseLockfile]: buildToolLockfiles(session.toolConfigurations)[GSPOT_PATHS.miseLockfile]!,
        '.gspot/mise.local.toml': '[env]\n',
    });
    const refusal = await captureRejection(installMiseTools(install));
    expect(refusal).toMatchObject({ code: 'install' });
    expect(refusal.message).toEndWith(`then run ${GSPOT_SCAN}.`);
    expect(refusal.message).not.toContain(GSPOT_INSTALL);
});

test('with no selected mise pin, the refusal of a stray mise file in .gspot names the command of its run', async () => {
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? '/tools/mise' : undefined));
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['spelling']) });
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall({ ...session, listHostTools: () => new Set() }, { rerun: GSPOT_SCAN });
    const project = install.generated.files.find(({ path }) => path === GSPOT_PATHS.miseProject)!;
    await createFileTree(sandbox.path, {
        [project.path]: project.content,
        [GSPOT_PATHS.miseLockfile]: buildToolLockfiles(session.toolConfigurations)[GSPOT_PATHS.miseLockfile]!,
        '.gspot/mise.local.toml': '[env]\n',
    });
    const { note } = await installMiseTools(install);
    expect(note).toEndWith(`then run ${GSPOT_SCAN}.`);
    expect(note).not.toContain(GSPOT_INSTALL);
});

test('mise fills missing release checksums from the audited pins without fetching archives', async () => {
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? '/tools/mise' : undefined));
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['spelling']) });
    using session = await openSession(sandbox.path);
    const install = await prepareMiseInstall(session);
    const url = 'https://github.com/tamasfe/taplo/releases/download/0.10.0/taplo-linux-x86_64.gz';
    const respond = Object.assign(() => Promise.resolve(new Response('archive')), { preconnect: fetch.preconnect });
    using request = spyOn(globalThis, 'fetch').mockImplementation(respond);
    using _commands = fakeCommands('mise', async (command, options) => {
        if (command[1] === 'lock') {
            const project = parse(await readFile(join(options.cwd, 'mise.toml'), 'utf8')) as MiseProject;
            const sections = Object.entries(project.tools).map(([name, version]) => {
                const key = /^[\w-]+$/u.test(name) ? name : JSON.stringify(name);
                const pin = typeof version === 'string' ? version : version.version;
                return `[[tools.${key}]]\nversion = "${pin}"\n\n[tools.${key}."platforms.linux-x64"]\nurl = "${url}"\n`;
            });
            await writeFile(join(options.cwd, 'mise.lock'), sections.join('\n'));
        }
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    await installMiseTools(install);
    const lockfile = await readFile(join(sandbox.path, GSPOT_PATHS.miseLockfile), 'utf8');
    expect(request).not.toHaveBeenCalled();
    expect(isMiseLockfileFresh(listMisePins(session.toolConfigurations), lockfile)).toBe(true);
    expect(lockfile).toStartWith('[[tools.');
    expect(lockfile).toContain(`[tools.taplo."platforms.linux-x64"]\nurl = "${url}"\nchecksum = `);
});

test('a GitHub limit named before the output is cut names the token, and not the network', async () => {
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? '/tools/mise' : undefined));
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['spelling']) });
    using session = await openSession(sandbox.path);
    const install = await prepareMiseInstall(session);
    const lockfile = buildToolLockfiles(session.toolConfigurations)[GSPOT_PATHS.miseLockfile]!;
    using _commands = fakeCommands('mise', async (command, options) => {
        if (command[1] === 'lock') await writeFile(join(options.cwd, 'mise.lock'), lockfile);
        return {
            code: command[1] === 'install' ? 1 : 0,
            stdout: '',
            stderr: `No lockfile URL found for the tool\n${'progress\n'.repeat(1000)}`,
            end: 'exited',
            duration: 1,
        };
    });
    const { message } = await captureRejection(installMiseTools(install));
    expect(message).toContain(GITHUB_TOKEN_MESSAGE.replace('<command>', () => GSPOT_INSTALL));
    expect(message).not.toContain(NETWORK_ADVICE);
});

test.each([
    { name: 'the address', userInfo: '', advised: '' },
    { name: 'the address without its credentials', userInfo: 'mirror:mirror-password@', advised: `${REDACTED}@` },
])(
    'a checksum mismatch that the shown output leaves out still names $name and both checksums, then a rerun',
    async ({ userInfo, advised }) => {
        using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? '/tools/mise' : undefined));
        await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['spelling']) });
        using session = await openSession(sandbox.path);
        const install = await prepareMiseInstall(session);
        await createFileTree(sandbox.path, {
            [GSPOT_PATHS.miseLockfile]: buildToolLockfiles(session.toolConfigurations)[GSPOT_PATHS.miseLockfile]!,
        });
        const output = CHECKSUM_MISMATCH_OUTPUT.replaceAll('http://', () => `http://${userInfo}`);
        const stderr = `${output}${'progress\n'.repeat(1000)}`;
        using _commands = fakeCommands('mise', () =>
            Promise.resolve({ code: 1, stdout: '', stderr, end: 'exited', duration: 1 }),
        );
        const { message } = await captureRejection(installMiseTools(install));
        const lines = CHECKSUM_MISMATCH_LINES.replace('http://', () => `http://${advised}`);
        const advice = CHECKSUM_MISMATCH_MESSAGE.replace('<command>', () => GSPOT_INSTALL);
        expect(message).toEndWith(`progress\n${lines}\n${advice}`);
        expect(message).not.toContain('mirror-password');
        expect(message).not.toContain(NETWORK_ADVICE);
    },
);

test('mise lock starts fresh from a broken lockfile', async () => {
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? '/tools/mise' : undefined));
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['spelling']),
        [GSPOT_PATHS.miseLockfile]: 'tools = [',
    });
    using session = await openSession(sandbox.path);
    const install = await prepareMiseInstall(session);
    const lockfiles = buildToolLockfiles(session.toolConfigurations);
    const copied: boolean[] = [];
    using _commands = fakeCommands('mise', async (command, options) => {
        if (command[1] === 'lock') {
            copied.push(existsSync(join(options.cwd, 'mise.lock')));
            await writeFile(join(options.cwd, 'mise.lock'), lockfiles[GSPOT_PATHS.miseLockfile]!);
        }
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    await installMiseTools(install);
    expect(copied).toStrictEqual([false]);
    const lockfile = await readFile(join(sandbox.path, GSPOT_PATHS.miseLockfile), 'utf8');
    expect(isMiseLockfileFresh(listMisePins(session.toolConfigurations), lockfile)).toBe(true);
});

test('a failed mise tool installs again at its pin with the force flag', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['spelling']) });
    using session = await openSession(sandbox.path);
    const install = await prepareMiseInstall(session);
    const [pin] = listMisePins(session.toolConfigurations) as [MiseToolPin];
    using _commands = fakeCommands('mise', () =>
        Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 }),
    );
    await reinstallMiseTools(install, [pin]);
    expect(install.steps.filter((command) => command[1] === 'install')).toStrictEqual([
        ['mise', 'install', '--force', `${pin.name}@${pin.version}`],
    ]);
});
