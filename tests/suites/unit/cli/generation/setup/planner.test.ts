import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { test, spyOn, expect } from 'bun:test';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { planInit, writeInitFiles } from '#cli/generation/setup/planner.ts';

test('init writes no file when a config that it replaces changes after the plan reads it', async () => {
    await using sandbox = await createGitSandbox({ '.editorconfig': 'root = true\n' });
    const planned = await planInit(sandbox.path, {}, GSPOT_INSTALL);
    using _session = planned.session;
    await writeFile(
        join(sandbox.path, '.editorconfig'),
        `root = true

[*]
indent_style = tab
`,
    );
    const refusal = await captureRejection(writeInitFiles(sandbox.path, planned));
    expect(refusal).toMatchObject({
        name: 'GspotError',
        code: 'writing',
        message: expect.stringContaining('.editorconfig') as string,
    });
    expect(existsSync(join(sandbox.path, 'gspot.toml'))).toBe(false);
    expect(existsSync(join(sandbox.path, 'mise.toml'))).toBe(false);
});

test('init writes no file when the pin file breaks after the plan reads it', async () => {
    await using sandbox = await createGitSandbox({ 'mise.toml': '[tools]\n' });
    const planned = await planInit(sandbox.path, {}, GSPOT_INSTALL);
    using _session = planned.session;
    await writeFile(join(sandbox.path, 'mise.toml'), '[tools\n');
    const refusal = await captureRejection(writeInitFiles(sandbox.path, planned));
    expect(refusal).toMatchObject({ name: 'GspotError', message: expect.stringContaining('mise.toml') as string });
    expect(existsSync(join(sandbox.path, 'gspot.toml'))).toBe(false);
});

test('canceling setup during a Swift grammar download leaves no grammar or generated files', async () => {
    await using sandbox = await createGitSandbox({ 'Main.swift': 'import SwiftUI\n' });
    const cache = join(sandbox.path, 'cache');
    using environment = overrideEnvironment({ XDG_CACHE_HOME: cache });
    const controller = new AbortController();
    let isCanceled = false;
    using request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(
            (_url: unknown, init?: RequestInit) => {
                controller.abort(new Error('Interrupted Swift download'));
                isCanceled = init?.signal?.aborted === true;
                return Promise.reject(new Error('The response was interrupted.'));
            },
            { preconnect: fetch.preconnect },
        ),
    );
    const error = await captureRejection(planInit(sandbox.path, {}, GSPOT_INSTALL, controller.signal));
    expect(request).toHaveBeenCalledTimes(1);
    expect(isCanceled).toBe(true);
    expect(error.message).toBe('Interrupted Swift download');
    expect(existsSync(join(cache, 'gspot/grammars/swift.wasm'))).toBe(false);
    expect(existsSync(join(sandbox.path, 'gspot.toml'))).toBe(false);
});

test('init compares an existing CLI pin before planning replacements', async () => {
    const devDependencies = { [cliPackage.name]: '0.0.1' };
    await using sandbox = await createGitSandbox({
        'package.json': JSON.stringify({ devDependencies }),
        '.editorconfig': 'root = true\n',
    });
    const refusal = await captureRejection(planInit(sandbox.path, {}, GSPOT_INSTALL));
    expect(refusal).toMatchObject({ code: 'arguments' });
    expect(refusal.message).toContain('pins gspot 0.0.1');
    expect(existsSync(join(sandbox.path, 'gspot.toml'))).toBe(false);
    devDependencies[cliPackage.name] = cliPackage.version;
    await writeFile(join(sandbox.path, 'package.json'), JSON.stringify({ devDependencies }));
    const accepted = await planInit(sandbox.path, {}, GSPOT_INSTALL);
    using _session = accepted.session;
    expect(accepted.pinPath).toBeUndefined();
    await writeFile(join(sandbox.path, 'package.json'), '{');
    const broken = await captureRejection(planInit(sandbox.path, {}, GSPOT_INSTALL));
    expect(broken.message).toContain('package.json');
    expect(existsSync(join(sandbox.path, 'gspot.toml'))).toBe(false);
});
