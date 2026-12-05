import { join } from 'node:path';
import { testdir } from 'testdirs';
import { existsSync } from 'node:fs';
import { test, spyOn, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { planInit } from '#cli/generation/setup/planner.ts';
import { captureRejection } from '#tests/setup/matchers.ts';
import { installGrammars } from '#cli/tools/installers/grammars.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { serveGrammar, buildSandboxToolInstall } from '#tests/setup/cli/tools.ts';

test.each([
    { command: 'gspot check', read: (path: string) => openSession(path) },
    { command: 'gspot init', read: (path: string) => planInit(path, {}, GSPOT_INSTALL) },
])('$command downloads the Swift grammar before it reads a Swift file', async ({ read }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'App.swift': 'import Foo\n',
    });
    await using cache = await testdir();
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: cache.path });
    using _request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(serveGrammar, { preconnect: fetch.preconnect }),
    );
    await read(sandbox.path);
    expect(existsSync(join(cache.path, 'gspot/grammars/swift.wasm'))).toBe(true);
});

test('install downloads the grammars of the repository once, and refuses other bytes', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]), 'entry.sh': 'echo a\n' });
    await using cache = await testdir();
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: cache.path });
    const install = await buildSandboxToolInstall(await openSession(sandbox.path));
    using request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.resolve(new Response('other bytes')), { preconnect: fetch.preconnect }),
    );
    const refused = await captureRejection(installGrammars(install));
    expect(refused).toMatchObject({ name: 'GspotError', code: 'install' });
    expect(refused.message).toContain('bash');
    expect(existsSync(join(cache.path, 'gspot/grammars/bash.wasm'))).toBe(false);
    request.mockImplementation(Object.assign(serveGrammar, { preconnect: fetch.preconnect }));
    expect(await installGrammars(install)).toBe('installed 2 grammars');
    expect(existsSync(join(cache.path, 'gspot/grammars/bash.wasm'))).toBe(true);
    expect(await installGrammars(install)).toBe('');
});

test('install downloads the css grammar for any component file, also one without a style block', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript']),
        'Note.vue': '<template><p class="note">Text.</p></template>\n',
    });
    await using cache = await testdir();
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: cache.path });
    const install = await buildSandboxToolInstall(await openSession(sandbox.path));
    using _request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(serveGrammar, { preconnect: fetch.preconnect }),
    );
    await installGrammars(install);
    expect(existsSync(join(cache.path, 'gspot/grammars/css.wasm'))).toBe(true);
});
