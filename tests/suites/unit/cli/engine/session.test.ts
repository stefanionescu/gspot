import { testdir } from 'testdirs';
import { test, spyOn, expect } from 'bun:test';
import { createRunCache } from '#cli/system/cache.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { compareText } from '#cli/system/text/order.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { listAlwaysSelected } from '#cli/manifests/select.ts';
import { buildSettingsFromTable } from '#cli/settings/parse.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { openSession, listSessionFiles } from '#cli/engine/session.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('all selects the always-selected configurations from an empty list', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { level: 'all' }),
        'source.js': 'export const port = 8080;\n',
        'guide.md': '# Guide\n',
        'app/package.json': '{"name":"app","private":true}',
        'app/source.js': 'export const port = 3000;\n',
    });
    commitAll(sandbox.path);
    const session = await openSession(sandbox.path);
    const selected = new Set(
        session.scopes.flatMap((scope) => scope.configurations.map((configuration) => configuration.name)),
    );
    expect([...selected].toSorted(compareText)).toStrictEqual(listAlwaysSelected().toSorted(compareText));
});

test('a session lists a Swift file without reading the Swift grammar that the shared folder holds', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'App.swift': 'import Foo\n',
    });
    // A SHA-256 test of these bytes fails and downloads the grammar again, so no download shows that no read ran.
    await using cache = await testdir({ 'gspot/grammars/swift.wasm': 'other bytes' });
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: cache.path });
    using request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.reject(new Error('The test serves no download.')), {
            preconnect: fetch.preconnect,
        }),
    );
    await listSessionFiles(createRunCache(sandbox.path), { settings: buildSettingsFromTable({}) }, GSPOT_INSTALL);
    expect(request).not.toHaveBeenCalled();
});
