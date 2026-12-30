import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, spyOn, expect } from 'bun:test';
import { existsSync, readFileSync } from 'node:fs';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { serveGrammar } from '#tests/setup/cli/tools.ts';
import { planInit } from '#cli/generation/setup/planner.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { SWIFT_UI_FILES } from '#tests/config/setup/languages.ts';
import { installGrammars } from '#cli/tools/installers/grammars.ts';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SHARED_GRAMMARS } from '#tests/setup/runner/run-folder.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test.each([
    { command: 'gspot check', read: (path: string) => openSession(path) },
    { command: 'gspot init', read: (path: string) => planInit(path, {}, GSPOT_INSTALL) },
])('$command downloads the Swift grammar to identify SwiftUI imports', async ({ read }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        ...SWIFT_UI_FILES,
    });
    await using cache = await testdir();
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: cache.path });
    using _request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(serveGrammar, { preconnect: fetch.preconnect }),
    );
    const result = await read(sandbox.path);
    using session = 'session' in result ? result.session : result;
    expect(session.repository.files.find(({ path }) => path === 'App.swift')?.tags).toContain('swift-import:SwiftUI');
    expect(existsSync(join(cache.path, 'gspot/grammars/swift.wasm'))).toBe(true);
});

test('gspot init replaces a damaged Swift grammar before it reads a Swift file', async () => {
    await using sandbox = await createGitSandbox(SWIFT_UI_FILES);
    await using cache = await testdir({ 'gspot/grammars/swift.wasm': 'other bytes' });
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: cache.path });
    using _request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(serveGrammar, { preconnect: fetch.preconnect }),
    );
    const planned = await planInit(sandbox.path, {}, GSPOT_INSTALL);
    using session = planned.session;
    expect(session.repository.files.find(({ path }) => path === 'App.swift')?.tags).toContain('swift-import:SwiftUI');
    expect(readFileSync(join(cache.path, 'gspot/grammars/swift.wasm'))).toStrictEqual(
        readFileSync(join(SHARED_GRAMMARS, 'swift.wasm')),
    );
});

test('install downloads the grammars of the repository once, and refuses other bytes', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]), 'entry.sh': 'echo a\n' });
    await using cache = await testdir();
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: cache.path });
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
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
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    using _request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(serveGrammar, { preconnect: fetch.preconnect }),
    );
    await installGrammars(install);
    expect(existsSync(join(cache.path, 'gspot/grammars/css.wasm'))).toBe(true);
});
