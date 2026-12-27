import http from 'node:http';
import { test, spyOn, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { HOLD_ADVICE, ESLINT_RELEASE } from '#tests/config/tools/installers.ts';
import { listPythonReleases, readReleaseAgeHold } from '#cli/tools/installers/network/releases.ts';

test.each([
    { name: 'a release inside the hold', status: 200, published: { '99.0.0': new Date() }, expected: HOLD_ADVICE },
    { name: 'a release older than the hold', status: 200, published: { '99.0.0': new Date(0) }, expected: '' },
    { name: 'a failed lookup', status: 500, published: {}, expected: '' },
    {
        name: 'a registry without the package',
        status: 404,
        published: {},
        expected: 'The registry has no release eslint@99.0.0.\n',
    },
    {
        name: 'a package without the release',
        status: 200,
        published: { '1.0.0': new Date(0) },
        expected: 'The registry has no release eslint@99.0.0.\n',
    },
])('$name gives its explanation', async ({ status, published, expected }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    using _registry = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.resolve(Response.json({ time: published }, { status })), {
            preconnect: fetch.preconnect,
        }),
    );
    const output = 'npm error notarget No matching version found for eslint@99.0.0 with a date before 10/23/2026.';
    const prettier = { ...ESLINT_RELEASE, label: 'prettier@3.8.1' };
    expect(await readReleaseAgeHold(install, output, [ESLINT_RELEASE, prettier])).toBe(expected);
});

test.each([
    { name: 'an unreachable registry', failure: new TypeError('Fetch failed.') },
    { name: 'a registry that does not answer in time', failure: new DOMException('Timed out.', 'TimeoutError') },
])('$name adds no explanation', async ({ failure }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    using _registry = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.reject(failure), { preconnect: fetch.preconnect }),
    );
    const output = 'npm error notarget No matching version found for eslint@99.0.0.';
    expect(await readReleaseAgeHold(install, output, [ESLINT_RELEASE])).toBe('');
});

test.each([
    { name: 'a proxy page that is not JSON', respond: () => new Response('<html>') },
    { name: 'a registry body without a time field', respond: () => Response.json({}) },
    { name: 'an answer without a body', respond: () => new Response(null) },
])('a release lookup that gets $name adds no explanation', async ({ respond }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    using _registry = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.resolve(respond()), { preconnect: fetch.preconnect }),
    );
    const output = 'npm error notarget No matching version found for eslint@99.0.0.';
    expect(await readReleaseAgeHold(install, output, [ESLINT_RELEASE])).toBe('');
});

test('the release lookup turns on the proxy that the environment names', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    using _environment = overrideEnvironment({ HTTPS_PROXY: 'https://proxy.example.com:8080' });
    // The real call sets a proxy for every test that shares this process.
    using setProxy = spyOn(http, 'setGlobalProxyFromEnv').mockReturnValue(() => {});
    using _registry = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.reject(new TypeError('Fetch failed.')), { preconnect: fetch.preconnect }),
    );
    const output = 'npm error notarget No matching version found for eslint@99.0.0.';
    await readReleaseAgeHold(install, output, [ESLINT_RELEASE]);
    expect(setProxy).toHaveBeenCalledTimes(1);
});

test('a release age of zero makes no registry lookup', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    using registry = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.reject(new TypeError('Unexpected lookup.')), { preconnect: fetch.preconnect }),
    );
    const output = 'npm error notarget No matching version found for eslint@99.0.0.';
    expect(await readReleaseAgeHold({ ...install, releaseAgeDays: 0 }, output, [ESLINT_RELEASE])).toBe('');
    expect(registry).not.toHaveBeenCalled();
});

test('a canceled install ends a release lookup that waits for the registry', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const controller = new AbortController();
    const session = await openSession(sandbox.path, { cancelSignal: controller.signal });
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    const cancel = new Error('The install was canceled.');
    const cancelWhileWaiting = (_request: Parameters<typeof fetch>[0], init?: Parameters<typeof fetch>[1]) => {
        const answer = Promise.withResolvers<Response>();
        init?.signal?.addEventListener('abort', () => {
            answer.reject(cancel);
        });
        controller.abort(cancel);
        return answer.promise;
    };
    using _registry = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(cancelWhileWaiting, { preconnect: fetch.preconnect }),
    );
    const output = 'npm error notarget No matching version found for eslint@99.0.0.';
    expect(await captureRejection(readReleaseAgeHold(install, output, [ESLINT_RELEASE]))).toBe(cancel);
});

test('a recent PyPI release is held while a binary outside the registry makes no age request', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    using session = await openSession(sandbox.path);
    const install = await buildToolInstall(session, { rerun: GSPOT_INSTALL });
    using request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(
            () => Promise.resolve(Response.json({ urls: [{ upload_time_iso_8601: new Date().toISOString() }] })),
            { preconnect: fetch.preconnect },
        ),
    );
    const releases = listPythonReleases(['ruff==99.0.0']);
    expect(await readReleaseAgeHold(install, 'mise: shellcheck 0.11.0', releases)).toBe('');
    expect(request).not.toHaveBeenCalled();
    expect(await readReleaseAgeHold(install, 'No release matches ruff==99.0.0', releases)).toContain(
        'ruff==99.0.0 came out less than',
    );
    expect(request).toHaveBeenCalledTimes(1);
});
