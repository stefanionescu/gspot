import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, spyOn, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { listPackagePins } from '#cli/tools/pins.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { rm, readFile, writeFile } from 'node:fs/promises';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { GSPOT_PATHS, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { fakeCommands, fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import { PYTHON_TOOL_PROJECT, UV_LOCKFILE_CREDENTIAL_MESSAGE } from '#cli/config/tools/installers.ts';
import { installPythonTools, planPythonLockfile, installPythonProjects } from '#cli/tools/installers/python/project.ts';

import {
    PYTHON_INSTALL_FILES,
    PYTHON_TOOL_LOCKFILE,
    PYTHON_TOOL_PROJECT_TEXT,
} from '#tests/config/tools/installers.ts';

test('a failed uv sync hides index passwords', async () => {
    await using sandbox = await createGitSandbox(PYTHON_INSTALL_FILES);

    using _boundary = fakeCommands('unavailable-uv', () => {
        return Promise.resolve({
            code: 7,
            stdout: 'index password test%2Bpassword test+password',
            stderr: 'interpreter unavailable',
            end: 'exited',
            duration: 1,
        });
    });
    const session = await openSession(sandbox.path);
    const install = installPythonTools(await buildToolInstall(session, { rerun: GSPOT_INSTALL }), 'unavailable-uv');
    const installationError = await captureRejection(install);
    expect(installationError).toMatchObject({ name: 'GspotError', code: 'install' });
    for (const secret of ['test%2Bpassword', 'test+password']) expect(installationError.message).not.toContain(secret);
    expect(installationError.message).toContain('interpreter unavailable');
});

test('a successful uv run refuses a password in its new lockfile and the saved one stays', async () => {
    const stale = PYTHON_TOOL_LOCKFILE.replace('==4.0.0', '==5.0.0');
    await using sandbox = await createGitSandbox({ ...PYTHON_INSTALL_FILES, [GSPOT_PATHS.uvLockfile]: stale });

    using _boundary = fakeCommands('synthetic-uv', async (_command, options) => {
        await writeFile(join(options.cwd, 'uv.lock'), `${PYTHON_TOOL_LOCKFILE}\n# test+password\n`);
        return { code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 };
    });
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    const lockfileError = await captureRejection(
        planPythonLockfile(
            install,
            { path: GSPOT_PATHS.pythonProject, content: PYTHON_TOOL_PROJECT_TEXT },
            'synthetic-uv',
        ),
    );
    expect(lockfileError).toMatchObject({ code: 'install', message: UV_LOCKFILE_CREDENTIAL_MESSAGE });
    expect(await readFile(join(sandbox.path, GSPOT_PATHS.uvLockfile), 'utf8')).toBe(stale);
});

test('install syncs each project that has a uv lockfile, and only those', async () => {
    await using sandbox = await createGitSandbox({
        ...PYTHON_INSTALL_FILES,
        'gspot.toml': buildSandboxSettings([], { scopes: [{ path: 'api' }] }),
        'pyproject.toml': '[project]\nname = "root"\nversion = "1.0.0"\n',
        'uv.lock': 'version = 1\n',
        'api/pyproject.toml': '[project]\nname = "api"\nversion = "1.0.0"\n',
    });
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? null : undefined));
    using _boundary = fakeCommands('project-uv', () =>
        Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 }),
    );
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    const lines = await installPythonProjects(install, 'project-uv');
    expect(install.steps.filter(([program]) => program === 'project-uv')).toStrictEqual([
        ['project-uv', 'sync', '--locked', '--inexact'],
    ]);
    expect(lines).toStrictEqual(['installed the Python environment of the repository root']);
});

test.each([
    { name: 'Git does not track', staged: ['pyproject.toml'], deleted: [] },
    { name: 'Git tracks but the user deleted', staged: ['pyproject.toml', 'uv.lock'], deleted: ['uv.lock'] },
])('install syncs no project whose uv lockfile $name', async ({ staged, deleted }) => {
    await using sandbox = await createGitSandbox({
        ...PYTHON_INSTALL_FILES,
        'pyproject.toml': '[project]\nname = "root"\nversion = "1.0.0"\n',
        'uv.lock': 'version = 1\n',
    });
    runGitStep(sandbox.path, ['add', ...staged]);
    await Promise.all(deleted.map((path) => rm(join(sandbox.path, path))));
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? null : undefined));
    using _boundary = fakeCommands('project-uv', () =>
        Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 }),
    );
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    expect(await installPythonProjects(install, 'project-uv')).toStrictEqual([]);
    expect(install.steps.filter(([program]) => program === 'project-uv')).toStrictEqual([]);
});

test.each([
    {
        name: 'a stale uv.lock',
        stderr: 'error: The lockfile at `uv.lock` needs to be updated, but `--locked` was provided.',
        advice: 'Run uv lock in the repository root to update uv.lock, then run gspot install again.',
    },
    {
        name: 'another uv sync failure',
        stderr: 'error: Failed to fetch: `https://pypi.org/simple/requests/`',
        advice: 'Check the network or proxy, then run again.',
    },
])('$name ends the install error with the advice: $advice', async ({ stderr, advice }) => {
    await using sandbox = await createGitSandbox({
        ...PYTHON_INSTALL_FILES,
        'pyproject.toml': '[project]\nname = "root"\nversion = "1.0.0"\n',
        'uv.lock': 'version = 1\n',
    });
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? null : undefined));
    using _boundary = fakeCommands('project-uv', () =>
        Promise.resolve({ code: 1, stdout: '', stderr, end: 'exited', duration: 1 }),
    );
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    const installationError = await captureRejection(installPythonProjects(install, 'project-uv'));
    expect(installationError).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(installationError.message.split('\n').at(-1)).toBe(advice);
});

test.each([
    { name: 'a mise config of the repository pins', source: 'mise.toml', flags: ['--python', '/pins/python'] },
    { name: 'only a mise config outside the repository names', source: '../mise.toml', flags: [] },
])('install builds a new project environment on the Python that $name: $flags', async ({ source, flags }) => {
    await using sandbox = await createGitSandbox({
        ...PYTHON_INSTALL_FILES,
        'pyproject.toml': '[project]\nname = "root"\nversion = "1.0.0"\n',
        'uv.lock': 'version = 1\n',
    });
    const session = await openSession(sandbox.path);
    const listed = JSON.stringify([
        { version: '3.12.0', source: { type: 'mise.toml', path: join(session.root, source) } },
    ]);
    using _lookup = fakeExecutableLookup((name) => (name === 'mise' ? '/tools/mise' : undefined));
    using _boundary = fakeCommands(
        ([program]) => program === 'project-uv' || program === 'mise',
        ([program, action]) => {
            if (program !== 'mise')
                return Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 });
            return Promise.resolve({
                code: 0,
                stdout: action === 'ls' ? listed : '/pins/python\n',
                stderr: '',
                end: 'exited',
                duration: 1,
            });
        },
    );
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    await installPythonProjects(install, 'project-uv');
    expect(install.steps.filter(([program]) => program === 'project-uv')).toStrictEqual([
        ['project-uv', 'sync', '--locked', '--inexact', ...flags],
    ]);
});

test('a uv sync held by the release age names the PyPI release and its age', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['python']) });
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    const [pin] = listPackagePins(session.toolConfigurations).python as [string];
    const [name, version] = pin.split('==') as [string, string];
    using _boundary = fakeCommands('age-uv', () =>
        Promise.resolve({ code: 1, stdout: '', stderr: `No solution found for ${pin}`, end: 'exited', duration: 1 }),
    );
    using registry = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.resolve(Response.json({ urls: [{ upload_time_iso_8601: new Date() }] })), {
            preconnect: fetch.preconnect,
        }),
    );
    const error = await captureRejection(installPythonTools(install, 'age-uv'));
    expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(error.message).toStartWith(`${pin} came out less than ${String(install.releaseAgeDays)} days ago`);
    expect(registry.mock.calls.map(([url]) => url)).toStrictEqual([`https://pypi.org/pypi/${name}/${version}/json`]);
});

test('a missing uv reports installation advice and removes the temporary index settings', async () => {
    await using sandbox = await createGitSandbox(PYTHON_INSTALL_FILES);
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    using uv = fakeCommands('missing-uv', () =>
        Promise.resolve({ code: 127, stdout: '', stderr: '', end: 'missing', duration: 1 }),
    );
    const error = await captureRejection(installPythonTools(install, 'missing-uv'));
    expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(error.message).toContain('uv');
    expect(error.message).toContain('install');
    expect(uv).toHaveBeenCalledTimes(1);
    const [command, options] = uv.mock.calls[0]!;
    const folder = join(session.root, '.gspot');
    const config = command.at(-1)!;
    expect(command).toStrictEqual([
        'missing-uv',
        'sync',
        '--locked',
        '--no-install-project',
        '--python',
        PYTHON_TOOL_PROJECT['requires-python'].slice(2),
        '--project',
        folder,
        '--directory',
        folder,
        '--config-file',
        config,
    ]);
    expect(options.cwd).toBe(folder);
    expect(options.env?.['UV_PROJECT_ENVIRONMENT']).toBe(join(folder, '.venv'));
    expect(config).toEndWith('uv.toml');
    expect(existsSync(config)).toBe(false);
    expect(await readFile(join(sandbox.path, GSPOT_PATHS.uvLockfile), 'utf8')).toBe(PYTHON_TOOL_LOCKFILE);
});
