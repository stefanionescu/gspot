import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { join, parse } from 'node:path';
import { createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { symlink, writeFile } from 'node:fs/promises';
import { listNpmProjectPins } from '#cli/tools/pins.ts';
import { listHostCheckTools } from '#cli/engine/plan/tools.ts';
import { buildToolLockfiles } from '#tests/setup/cli/tools.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { GSPOT_PATHS, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { fakeCommands, fakeExecutableLookup } from '#tests/setup/system/fakes.ts';

import {
    listStaleLockfiles,
    installNpmToolProject,
    isEveryEnvironmentReady,
    installPythonToolProjects,
} from '#cli/tools/installers/projects.ts';

function buildNpmLockfile(packageManager: 'bun' | 'npm', pins: Record<string, string>): string {
    const entries = Object.entries(pins);
    if (packageManager === 'bun')
        return JSON.stringify({
            workspaces: { '': { devDependencies: pins } },
            packages: Object.fromEntries(
                entries.map(([name, version]) => [name, [`${name}@${version}`, '', {}, 'sha512-YQ==']]),
            ),
        });
    return JSON.stringify({
        packages: {
            '': { devDependencies: pins },
            ...Object.fromEntries(
                entries.map(([name, version]) => [`node_modules/${name}`, { version, integrity: 'sha512-YQ==' }]),
            ),
        },
    });
}

test('a Yarn 1 repository plans the npm tool lockfile', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'package.json': JSON.stringify({ private: true, packageManager: 'yarn@1.22.22' }),
    });
    const session = await openSession(sandbox.path);
    const generated = buildGeneratedFiles(session);
    const lockfiles = listStaleLockfiles(session, generated.files);
    expect(
        lockfiles.filter(({ path }) => path !== GSPOT_PATHS.uvLockfile && path !== GSPOT_PATHS.miseLockfile),
    ).toStrictEqual([{ path: '.gspot/package-lock.json', kind: 'absent' }]);
});

test('tool lockfiles report missing and changed projects and omit current projects', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python']),
        'package.json': '{"private":true,"packageManager":"bun@1.4.2"}',
    });
    const session = await openSession(sandbox.path);
    const generated = buildGeneratedFiles(session).files;
    const paths = [GSPOT_PATHS.miseLockfile, '.gspot/bun.lock', GSPOT_PATHS.uvLockfile];
    expect(listStaleLockfiles(session, generated)).toStrictEqual(paths.map((path) => ({ path, kind: 'absent' })));
    const lockfiles = buildToolLockfiles(session.toolConfigurations);
    await createFileTree(sandbox.path, lockfiles);
    expect(listStaleLockfiles(session, generated)).toStrictEqual([]);
    await createFileTree(sandbox.path, Object.fromEntries(paths.map((path) => [path, 'invalid ='])));
    expect(listStaleLockfiles(session, generated)).toStrictEqual(paths.map((path) => ({ path, kind: 'changed' })));
});

test('with no mise on PATH, the mise lockfile counts as current, because gspot install cannot write it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'package.json': '{"private":true,"packageManager":"bun@1.4.2"}',
    });
    const session = await openSession(sandbox.path);
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? null : undefined));
    expect(listStaleLockfiles(session, buildGeneratedFiles(session).files)).toStrictEqual([
        { path: '.gspot/bun.lock', kind: 'absent' },
    ]);
});

test('a changed npm tool lockfile installs into an empty node_modules', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'package.json': '{"private":true,"packageManager":"bun@0.0.0-test"}',
        [`${GSPOT_PATHS.nodeModules}/dropped/package.json`]: '{}\n',
    });
    const session = await openSession(sandbox.path);
    const lockfile = buildToolLockfiles(session.toolConfigurations)['.gspot/bun.lock']!;
    using _bun = fakeCommands('mise', async (command, options) => {
        if (command.includes('--lockfile-only')) await writeFile(join(options.cwd, 'bun.lock'), lockfile);
        const stdout = command.at(-1) === '--version' ? '0.0.0-test\n' : '';
        return { code: 0, stdout, stderr: '', end: 'exited', duration: 1 };
    });
    const install = await buildToolInstall(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    await installNpmToolProject(install);
    expect(existsSync(join(sandbox.path, GSPOT_PATHS.nodeModules, 'dropped'))).toBe(false);
});

test.each([
    { packageManager: 'bun', lockfileName: 'bun.lock' },
    { packageManager: 'npm', lockfileName: 'package-lock.json' },
] as const)(
    'with an ESLint plugin package record, a second $packageManager install locks no second time and keeps node_modules',
    async ({ packageManager, lockfileName }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['javascript'], {
                tables: '[[tools.eslint.plugins]]\nname = "acme"\npackage = "eslint-plugin-acme"\nversion = "1.2.3"\nrules = { no-legacy = [] }\n',
            }),
            'package.json': `{"private":true,"type":"module","packageManager":"${packageManager}@0.0.0-test"}`,
            [GSPOT_PATHS.npmProject]: '{}\n',
        });
        const session = await openSession(sandbox.path);
        const lockfile = buildNpmLockfile(packageManager, listNpmProjectPins(session));
        let lockRuns = 0;
        using _packageManager = fakeCommands('mise', async (command, options) => {
            if (command.at(-1) === '--version')
                return { code: 0, stdout: '0.0.0-test\n', stderr: '', end: 'exited', duration: 1 };
            const isLockRun =
                packageManager === 'bun' ? command.includes('--lockfile-only') : !command.includes('--no-save');
            if (isLockRun) {
                lockRuns += 1;
                await writeFile(join(options.cwd, lockfileName), lockfile);
            }
            return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
        });
        const install = await buildToolInstall(session, {
            checkTools: listHostCheckTools(session),
            rerun: GSPOT_INSTALL,
        });
        await installNpmToolProject(install);
        await createFileTree(sandbox.path, { [`${GSPOT_PATHS.nodeModules}/kept/package.json`]: '{}\n' });
        await installNpmToolProject(install);
        expect({
            lockRuns,
            hasKeptModules: existsSync(join(sandbox.path, GSPOT_PATHS.nodeModules, 'kept')),
        }).toStrictEqual({ lockRuns: 1, hasKeptModules: true });
    },
);

test.each([
    { name: 'an environment that uv sync --check accepts', venv: true, code: 0, synced: true },
    { name: 'an environment that differs from its lockfile', venv: true, code: 1, synced: false },
    { name: 'no environment', venv: false, code: 0, synced: false },
])('a uv-locked project counts as synced only with $name', async ({ venv, code, synced }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python']),
        'pyproject.toml': '[project]\nname = "example"\nversion = "1.0.0"\n',
        'uv.lock': 'version = 1\n',
        ...(venv && { '.venv/pyvenv.cfg': 'home = /usr/bin\n' }),
    });
    using _lookup = fakeExecutableLookup((name) => (name === 'uv' ? '/tools/uv' : undefined));
    using uv = fakeCommands('uv', () => Promise.resolve({ code, stdout: '', stderr: '', end: 'exited', duration: 1 }));
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    expect(await isEveryEnvironmentReady(install, [])).toBe(synced);
    expect(uv.mock.calls.map(([command]) => command)).toStrictEqual(
        venv ? [['/tools/uv', 'sync', '--locked', '--inexact', '--check']] : [],
    );
});

test('a uv-locked project whose .venv links to a folder runs uv sync --check and counts as synced', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python']),
        'pyproject.toml': '[project]\nname = "example"\nversion = "1.0.0"\n',
        'uv.lock': 'version = 1\n',
        'environment/pyvenv.cfg': '',
    });
    await symlink(join(sandbox.path, 'environment'), join(sandbox.path, '.venv'), 'junction');
    using _lookup = fakeExecutableLookup((name) => (name === 'uv' ? '/tools/uv' : undefined));
    using uv = fakeCommands('uv', () =>
        Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 }),
    );
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    expect(await isEveryEnvironmentReady(install, [])).toBe(true);
    expect(uv.mock.calls.map(([command]) => command)).toStrictEqual([
        ['/tools/uv', 'sync', '--locked', '--inexact', '--check'],
    ]);
});

test('a uv inside the repository never runs', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['python']) });
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    const folder = await writeProgramCommand(sandbox.path, 'bin/uv', 'fakes/tool', '--line', 'committed uv');
    using _environment = overrideEnvironment({ PATH: folder });
    const previous = process.cwd();
    // The program search skips the repository of the current folder, not of the session.
    process.chdir(sandbox.path);
    try {
        const [run] = await Promise.allSettled([installPythonToolProjects(install, [])]);
        expect(install.steps.map(([program = '']) => parse(program).name)).not.toContain('uv');
        expect(run.status).toBe('fulfilled');
    } finally {
        process.chdir(previous);
    }
});
