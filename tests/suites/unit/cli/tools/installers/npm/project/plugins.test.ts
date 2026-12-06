import { test, spyOn, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { listPackagePins } from '#cli/tools/pins.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildNpmToolInstall } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { installNpmTools } from '#cli/tools/installers/npm/project.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    HELD_PLUGIN_OUTPUT,
    HELD_PLUGIN_SENTENCE,
    SCOPE_REGISTRY_FILES,
    PLUGIN_PACKAGE_TABLES,
    SCOPE_REGISTRY_RELEASE_URL,
} from '#tests/config/tools/installers.ts';

async function installHeldPlugin(files: Record<string, string>): Promise<{ error: Error; urls: unknown[] }> {
    await using sandbox = await createGitSandbox({
        ...files,
        'package.json': '{"private":true,"packageManager":"npm@11.19.0"}',
        'gspot.toml': buildSandboxSettings(['javascript'], { tables: PLUGIN_PACKAGE_TABLES }),
    });
    using _npm = fakeCommands('mise', () =>
        Promise.resolve({ code: 1, stdout: '', stderr: HELD_PLUGIN_OUTPUT, end: 'exited', duration: 1 }),
    );
    using registry = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.resolve(Response.json({ time: { '1.2.3': new Date() } })), {
            preconnect: fetch.preconnect,
        }),
    );
    const install = await buildNpmToolInstall(await openSession(sandbox.path));
    const error = await captureRejection(installNpmTools(install));
    return { error, urls: registry.mock.calls.map(([url]) => url) };
}

test('a failed install gives the hold sentence of a plugin pinned inside the release age', async () => {
    const { error } = await installHeldPlugin({});
    expect(error).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(error.message).toStartWith(HELD_PLUGIN_SENTENCE);
});

test('a failed install looks up a scoped plugin in the registry of its scope', async () => {
    const { urls } = await installHeldPlugin(SCOPE_REGISTRY_FILES);
    expect(urls).toStrictEqual([SCOPE_REGISTRY_RELEASE_URL]);
});

test('a successful install counts a plugin package among the npm tools', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"private":true,"packageManager":"npm@11.19.0"}',
        'gspot.toml': buildSandboxSettings(['javascript'], { tables: PLUGIN_PACKAGE_TABLES }),
    });
    using _npm = fakeCommands('mise', () =>
        Promise.resolve({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 }),
    );
    const install = await buildNpmToolInstall(await openSession(sandbox.path));
    const configurationTools = Object.keys(listPackagePins(install.session.toolConfigurations).npm).length;
    expect(await installNpmTools(install)).toStartWith(`installed ${String(configurationTools + 1)} `);
});
