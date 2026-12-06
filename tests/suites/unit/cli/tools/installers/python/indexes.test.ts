import { join } from 'node:path';
import { rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { parse } from '@decimalturn/toml-patch';
import { testdir, createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import type { GspotError } from '#cli/system/errors.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { listHostCheckTools } from '#cli/engine/plan/tools.ts';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { GSPOT_PATHS, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { parseUvLockfile } from '#cli/parsers/projects/tool-lockfiles.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { installPythonTools } from '#cli/tools/installers/python/project.ts';
import { readPythonIndexSettings } from '#cli/tools/installers/python/indexes.ts';
import { hasAllowedPythonOrigins } from '#cli/tools/installers/python/lockfiles.ts';

import {
    UV_TOML,
    PYPROJECT_UV_INDEX,
    INVALID_UV_SETTINGS,
    PYTHON_TOOL_LOCKFILE,
} from '#tests/config/tools/installers.ts';

async function readInstalledSettings(root: string, releaseAgeDays: number): Promise<unknown> {
    const settings: unknown[] = [];
    using _boundary = fakeCommands('settings-uv', (command) => {
        const file = command[command.indexOf('--config-file') + 1];
        if (file === undefined) throw new Error('The uv command received no settings file.');
        settings.push(parse(readFileSync(file, 'utf8')));
        return Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 });
    });
    const session = await openSession(root);
    const install = await buildToolInstall(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    await installPythonTools({ ...install, releaseAgeDays }, 'settings-uv');
    expect(settings).toHaveLength(1);
    return settings[0];
}

test.each(INVALID_UV_SETTINGS)(
    'invalid $file $field settings name the file and field',
    async ({ file, field, text }) => {
        await using sandbox = await testdir({ [file]: text });
        expect(() => readPythonIndexSettings(sandbox.path)).toThrow(
            expect.objectContaining({
                name: 'GspotError',
                code: 'parse',
                message: expect.stringContaining(`${file}: ${field}`) as string,
            }) as GspotError,
        );
    },
);

test('uv.toml wins and local index paths are read relative to the repository', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'uv.toml': UV_TOML,
        'pyproject.toml': PYPROJECT_UV_INDEX,
    });
    expect(readPythonIndexSettings(sandbox.path).credentials).toStrictEqual(['test%2Bpassword', 'test+password']);
    expect(await readInstalledSettings(sandbox.path, 7)).toStrictEqual({
        'exclude-newer': '7 days',
        'index-url': 'https://alex:test%2Bpassword@example.com/simple',
        'find-links': [join(sandbox.path, 'wheels'), 'https://example.com/wheels'],
        offline: true,
        index: [{ name: 'local', url: join(sandbox.path, 'packages') }],
    });
});

test('project index settings apply only without uv.toml, and missing or empty files give none', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'pyproject.toml': PYPROJECT_UV_INDEX,
    });
    expect(await readInstalledSettings(sandbox.path, 7)).toStrictEqual({
        'exclude-newer': '7 days',
        'index-url': 'https://example.com/simple',
        'find-links': [join(sandbox.path, 'wheels')],
    });
    await createFileTree(sandbox.path, { 'uv.toml': '' });
    expect(await readInstalledSettings(sandbox.path, 7)).toStrictEqual({
        'exclude-newer': '7 days',
    });
    await rm(join(sandbox.path, 'uv.toml'));
    await rm(join(sandbox.path, 'pyproject.toml'));
    expect(await readInstalledSettings(sandbox.path, 7)).toStrictEqual({
        'exclude-newer': '7 days',
    });
});

test('Python resolution excludes releases newer than the minimum release age', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    expect(await readInstalledSettings(sandbox.path, 14)).toStrictEqual({
        'exclude-newer': '14 days',
    });
    const saved = `${PYTHON_TOOL_LOCKFILE}\n[options]\nexclude-newer-span = "P7D"\n`;
    const lockfile = parseUvLockfile(GSPOT_PATHS.uvLockfile, saved)!;
    expect(hasAllowedPythonOrigins(lockfile, {}, 7)).toBe(true);
    expect(hasAllowedPythonOrigins(lockfile, {}, 14)).toBe(false);
});
