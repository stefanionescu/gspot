import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { test, spyOn, expect } from 'bun:test';
import { getTool } from '#cli/manifests/tools.ts';
import { testdir, createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { readdir, readFile } from 'node:fs/promises';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { GSPOT_PATHS, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import * as downloads from '#cli/tools/installers/network/downloads.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { hasValePackages, installValePackages } from '#cli/tools/installers/vale.ts';
import { PREVIOUS_BYTES, VALE_PACKAGES_INI } from '#tests/config/setup/configurations.ts';

import {
    VALE_PACKAGES,
    VALE_TEMPORARY_NAME,
    VALE_PACKAGE_FOLDERS,
    VALE_PACKAGE_RELEASES,
} from '#cli/config/tools/vale.ts';

async function writeValeProgram(root: string): Promise<string> {
    const configurations = readConfigurations();
    const tool = getTool(configurations.values(), 'vale');
    return writeProgramCommand(root, 'mise/bin/vale', 'fakes/tool', '--line', String(tool.version));
}

test('Vale packages are ready only with the generated vale.ini and the installed folders', async () => {
    await using sandbox = await testdir();
    expect(hasValePackages(sandbox.path)).toBe(false);
    await createFileTree(sandbox.path, { [GSPOT_PATHS.valeConfig]: VALE_PACKAGES_INI });
    expect(hasValePackages(sandbox.path)).toBe(false);
    for (const folder of VALE_PACKAGE_FOLDERS)
        await createFileTree(sandbox.path, { [`${GSPOT_PATHS.valePackages}/${folder}/.keep`]: '' });
    expect(hasValePackages(sandbox.path)).toBe(true);
});

test('install reclaims interrupted Vale downloads while preserving live downloads', async () => {
    const exited = 12_345;
    const stale = `.gspot/vale-${String(exited)}-abcdef`;
    const active = `.gspot/vale-${String(process.pid)}-abcdef`;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['prose'], { level: 'basic' }),
        [`${stale}/archive.zip`]: 'interrupted',
        [`${active}/archive.zip`]: 'active',
        '.gspot/vale-notes/notes.txt': 'authored',
    });
    const kill: typeof process.kill = process.kill.bind(process);
    using _processes = spyOn(process, 'kill').mockImplementation((pid, signal) => {
        if (pid === exited) throw Object.assign(new Error('The process exited.'), { code: 'ESRCH' });
        return kill(pid, signal);
    });
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    await installValePackages(install, []);
    expect(existsSync(join(sandbox.path, stale))).toBe(false);
    expect(existsSync(join(sandbox.path, `${active}/archive.zip`))).toBe(true);
    expect(existsSync(join(sandbox.path, '.gspot/vale-notes/notes.txt'))).toBe(true);
});

test('a changed Vale archive is refused before sync and preserves installed packages', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['prose'], { level: 'all' }),
        [GSPOT_PATHS.valeConfig]: VALE_PACKAGES_INI,
        [`${GSPOT_PATHS.valePackages}/Google/terms.yml`]: PREVIOUS_BYTES,
    });
    const miseBin = await writeValeProgram(sandbox.path);
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    using _request = spyOn(globalThis, 'fetch').mockResolvedValue(new Response('replaced archive'));
    const steps = [...install.steps];
    const error = await captureRejection(installValePackages(install, [miseBin]));
    expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(error.message).toContain('Google');
    expect(install.steps).toStrictEqual(steps);
    expect(await readFile(join(sandbox.path, `${GSPOT_PATHS.valePackages}/Google/terms.yml`), 'utf8')).toBe(
        PREVIOUS_BYTES,
    );
});

test('the Vale release file skips downloads while it names the pinned releases and every package folder exists', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['prose'], { level: 'all' }),
        [GSPOT_PATHS.valeReleases]: `${JSON.stringify(VALE_PACKAGE_RELEASES, null, JSON_INDENT)}\n`,
        [GSPOT_PATHS.valeConfig]: VALE_PACKAGES_INI,
        ...Object.fromEntries(
            VALE_PACKAGE_FOLDERS.map((folder) => [
                `${GSPOT_PATHS.valePackages}/${folder}/terms.yml`,
                'installed bytes',
            ]),
        ),
    });
    using request = spyOn(globalThis, 'fetch').mockRejectedValue(new Error('Unexpected download'));
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    expect(await installValePackages(install, [])).toBe('');
    expect(request).not.toHaveBeenCalled();
});

test.each([
    { name: 'a deleted folder', releases: VALE_PACKAGE_RELEASES, folders: VALE_PACKAGE_FOLDERS.slice(1) },
    { name: 'other releases', releases: {}, folders: VALE_PACKAGE_FOLDERS },
])('the Vale release file with $name downloads the packages again', async ({ releases, folders }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['prose'], { level: 'all' }),
        [GSPOT_PATHS.valeReleases]: `${JSON.stringify(releases, null, JSON_INDENT)}\n`,
        [GSPOT_PATHS.valeConfig]: VALE_PACKAGES_INI,
        ...Object.fromEntries(
            folders.map((folder) => [`${GSPOT_PATHS.valePackages}/${folder}/terms.yml`, 'installed bytes']),
        ),
    });
    const miseBin = await writeValeProgram(sandbox.path);
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    using request = spyOn(globalThis, 'fetch').mockRejectedValue(new Error('The download failed.'));
    const failure = await captureRejection(installValePackages(install, [miseBin]));
    expect(failure).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(request).toHaveBeenCalled();
});

test.each([
    { name: 'failed extraction', code: 3, expected: 'Vale sync failed (exit 3)' },
    { name: 'incomplete extraction', code: 0, expected: 'did not install every package' },
])('Vale keeps installed styles and removes temporary archives after $name', async ({ code, expected }) => {
    const previous = `${GSPOT_PATHS.valePackages}/Google/terms.yml`;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['prose'], { level: 'all' }),
        [GSPOT_PATHS.valeConfig]: VALE_PACKAGES_INI,
        [previous]: PREVIOUS_BYTES,
    });
    const miseBin = await writeValeProgram(sandbox.path);
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    using download = spyOn(downloads, 'downloadArchive').mockImplementation((_session, archive) =>
        Promise.resolve(Buffer.from(archive.url)),
    );
    using sync = fakeCommands(
        (command) => command.at(-1) === 'sync',
        async (command) => {
            const config = command[2]!;
            const text = await readFile(config, 'utf8');
            const paths = text.split('Packages = ', 2)[1]!.trim().split(', ');
            const archives = await Promise.all(paths.map(async (path) => readFile(path, 'utf8')));
            expect(archives).toStrictEqual(VALE_PACKAGES.map(({ url }) => url));
            await createFileTree(dirname(paths[0]!), { [`${GSPOT_PATHS.valePackages}/alex/half.yml`]: 'partial' });
            return { code, stdout: '', stderr: 'extract failed', end: 'exited', duration: 1 };
        },
    );
    const error = await captureRejection(installValePackages(install, [miseBin]));
    expect(download).toHaveBeenCalledTimes(VALE_PACKAGES.length);
    expect(sync).toHaveBeenCalledTimes(1);
    expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(error.message).toContain(expected);
    expect(await readFile(join(sandbox.path, previous), 'utf8')).toBe(PREVIOUS_BYTES);
    const files = await readdir(join(sandbox.path, '.gspot'));
    expect(files.filter((name) => VALE_TEMPORARY_NAME.test(name))).toStrictEqual([]);
});
