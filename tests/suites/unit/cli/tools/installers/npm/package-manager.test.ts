import semver from 'semver';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { MISSING_CODE } from '#cli/config/system.ts';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { interruptCommand } from '#tests/setup/system/processes.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { TOOL_NODE, RELEASE_AGE_VERSIONS } from '#cli/config/tools/installers.ts';
import { TOOL_ENVIRONMENT, MISE_INSTALL_URL } from '#cli/config/tools/programs.ts';
import { readToolPackageManager, assertPackageManagerVersion } from '#cli/tools/installers/npm/package-manager.ts';

const PNPM_MINIMUM = RELEASE_AGE_VERSIONS.pnpm;

const PNPM_MINIMUM_PATTERN = PNPM_MINIMUM.replaceAll('.', String.raw`\.`);

const PNPM_AGE_CASES = [
    { name: 'at the release age floor is accepted', version: PNPM_MINIMUM, expected: { status: 'fulfilled' } },
    {
        name: 'below the release age floor names the pin to change',
        version: `${String(semver.major(PNPM_MINIMUM))}.0.0`,
        expected: {
            status: 'rejected',
            reason: {
                name: 'GspotError',
                code: 'install',
                message: expect.stringMatching(
                    new RegExp(
                        String.raw`pnpm ${PNPM_MINIMUM_PATTERN} .*Change the pnpm version that package\.json pins\.$`,
                        'u',
                    ),
                ) as string,
            },
        },
    },
];

test('npm in place of Yarn 1 below the release age floor names its upgrade command', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'package.json': '{"private":true,"packageManager":"yarn@1.22.22"}',
    });
    using _manager = fakeCommands('npm', () =>
        Promise.resolve({ code: 0, stdout: '11.18.0\n', stderr: '', end: 'exited', duration: 1 }),
    );
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    const versionError = await captureRejection(assertPackageManagerVersion(install));
    expect(versionError).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(versionError.message).toContain('Found 11.18.0.');
    expect(versionError.message).toEndWith('Run npm install --global npm@latest.');
});

test('an install with an unpinned package manager runs its version command once and lists that run in its steps', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    using session = await openSession(sandbox.path);
    using run = fakeCommands('npm', () =>
        Promise.resolve({ code: 0, stdout: `${RELEASE_AGE_VERSIONS.npm}\n`, stderr: '', end: 'exited', duration: 1 }),
    );
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    await assertPackageManagerVersion(install);
    expect(run.mock.calls.map(([command]) => command)).toStrictEqual([['npm', '--version']]);
    expect(install.steps).toStrictEqual([['npm', '--version']]);
});

test.each(PNPM_AGE_CASES)('a pinned pnpm $name', async ({ version, expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'package.json': JSON.stringify({ private: true, packageManager: `pnpm@${version}` }),
    });
    using _manager = fakeCommands('mise', () =>
        Promise.resolve({ code: 0, stdout: `${version}\n`, stderr: '', end: 'exited', duration: 1 }),
    );
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    const [checked] = await Promise.allSettled([assertPackageManagerVersion(install)]);
    expect(checked).toMatchObject(expected);
});

test('a pinned pnpm that runs another major names both versions', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'package.json': '{"private":true,"packageManager":"pnpm@10.16.0"}',
    });
    using _manager = fakeCommands('mise', () =>
        Promise.resolve({ code: 0, stdout: '9.15.0\n', stderr: '', end: 'exited', duration: 1 }),
    );
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    const error = await captureRejection(assertPackageManagerVersion(install));
    expect(error).toMatchObject({ name: 'GspotError', code: 'tool' });
    expect(error.message).toContain('pnpm@10.x');
    expect(error.message).toContain('found 9.15.0');
});

test('a pinned pnpm without mise names mise, which starts the pin, as missing', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'package.json': '{"private":true,"packageManager":"pnpm@10.16.0"}',
    });
    using _mise = fakeCommands('mise', () =>
        Promise.resolve({ code: MISSING_CODE, stdout: '', stderr: '', end: 'missing', duration: 1 }),
    );
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    const error = await captureRejection(assertPackageManagerVersion(install));
    expect(error).toMatchObject({
        name: 'GspotError',
        code: 'tool',
        message: `The tool project requires pnpm@10.x, which gspot starts through mise, and mise is not on PATH. Install mise (${MISE_INSTALL_URL}) first.`,
    });
});

test('without a packageManager field, the tool project uses npm at the version it prints', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    await using bin = await testdir();
    await writeProgramCommand(bin.path, 'npm', 'fakes/tool', '--line', '10.9.0');
    using session = await openSession(sandbox.path);
    using _environment = overrideEnvironment({ PATH: bin.path });
    expect(await readToolPackageManager(session, [])).toStrictEqual({
        name: 'npm',
        version: '10.9.0',
        command: { name: 'npm' },
    });
});

test('Yarn uses npm without querying Yarn', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'package.json': '{"private":true,"packageManager":"yarn@1.22.22"}',
    });
    using session = await openSession(sandbox.path);
    using run = fakeCommands(undefined, () =>
        Promise.resolve({ code: 0, stdout: '11.19.0\n', stderr: '', end: 'exited', duration: 1 }),
    );
    expect(await readToolPackageManager(session, [])).toStrictEqual({
        name: 'npm',
        version: '11.19.0',
        command: { name: 'npm' },
    });
    expect(run.mock.calls.map(([command]) => command)).toStrictEqual([['npm', '--version']]);
});

test('the package manager version read runs npm with the tool environment', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    using session = await openSession(sandbox.path);
    using run = fakeCommands('npm', () =>
        Promise.resolve({ code: 0, stdout: '11.19.0\n', stderr: '', end: 'exited', duration: 1 }),
    );
    await readToolPackageManager(session, []);
    expect(run.mock.calls.map(([command, options]) => ({ command, env: options.env }))).toMatchObject([
        { command: ['npm', '--version'], env: TOOL_ENVIRONMENT },
    ]);
});

test.each([
    {
        name: 'a version that does not parse asks for a printed version',
        files: {},
        program: 'npm',
        run: { stdout: 'not a version\n' },
        message: 'Cannot read the npm version for the tool project. Check that npm --version prints a version.',
    },
    {
        name: 'a Yarn project whose npm cannot start is told to install npm, not to pin it',
        files: { 'package.json': '{"private":true,"packageManager":"yarn@1.22.22"}' },
        program: 'npm',
        run: { code: MISSING_CODE, end: 'missing' as const },
        message:
            'Cannot determine the npm version for the tool project: gspot cannot start npm from a PATH folder outside the repository. Install npm there, then run the command again.',
    },
    {
        name: 'a pnpm that exits non-zero keeps the command, its exit, and its output',
        files: { 'pnpm-lock.yaml': "lockfileVersion: '9.0'\n" },
        program: 'pnpm',
        run: { code: 1, stderr: 'ERROR: This version of pnpm requires at least Node.js v18.12\n' },
        message:
            'Cannot determine the pnpm version for the tool project: pnpm --version failed (exit 1).\nERROR: This version of pnpm requires at least Node.js v18.12',
    },
])('the version read fails with an install error: $name', async ({ files, program, run, message }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]), ...files });
    using session = await openSession(sandbox.path);
    using _manager = fakeCommands(program, () =>
        Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1, ...run }),
    );
    const error = await captureRejection(readToolPackageManager(session, []));
    expect(error).toMatchObject({ name: 'GspotError', code: 'install', message });
});

test('a pnpm only inside the repository fails the version read, and the error names both ways out', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'pnpm-lock.yaml': "lockfileVersion: '9.0'\n",
    });
    using session = await openSession(sandbox.path);
    const folder = await writeProgramCommand(sandbox.path, 'node_modules/.bin/pnpm', 'fakes/tool', '--line', '10.16.0');
    using _environment = overrideEnvironment({ PATH: folder });
    const previous = process.cwd();
    // The program search skips the repository of the current folder, not of the session.
    process.chdir(sandbox.path);
    try {
        const error = await captureRejection(readToolPackageManager(session, []));
        expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
        expect(error.message).toBe(
            'Cannot determine the pnpm version for the tool project: gspot cannot start pnpm from a PATH folder outside the repository. Install pnpm there, or pin an exact pnpm version in the packageManager field of package.json for gspot to start through mise, then run the command again.',
        );
    } finally {
        process.chdir(previous);
    }
});

test('canceling the npm probe stops its child before discovery finishes', async () => {
    const controller = new AbortController();
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    using session = await openSession(sandbox.path, { cancelSignal: controller.signal });
    using spawn = fakeCommands('npm', (_command, options) => interruptCommand(controller, options));
    const error = await captureRejection(readToolPackageManager(session, []));
    expect(error.message).toBe('Interrupted probe');
    expect(spawn).toHaveBeenCalledTimes(1);
    expect(await spawn.mock.results[0]?.value).toMatchObject({ end: 'canceled' });
});

test('the pinned package manager for tools runs with the tool Node.js version when the project pins Node.js 22', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript']),
        'package.json': '{"packageManager":"pnpm@10.30.0"}',
        'mise.toml': '[tools]\nnode = "22"\n',
    });
    using session = await openSession(sandbox.path);
    using mise = fakeCommands('mise', () =>
        Promise.resolve({ code: 0, stdout: '10.30.0\n', stderr: '', end: 'exited', duration: 1 }),
    );
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    await assertPackageManagerVersion(install);
    const expected = ['mise', 'exec', TOOL_NODE, 'pnpm@10.30.0', '--', 'pnpm', '--version'];
    expect(mise.mock.calls.map(([command]) => command)).toContainEqual(expected);
    expect(install.steps).toContainEqual(expected);
    expect(TOOL_NODE).not.toBe('node@22');
});
