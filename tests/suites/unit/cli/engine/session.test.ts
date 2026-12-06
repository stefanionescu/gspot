import { join } from 'node:path';
import { testdir } from 'testdirs';
import { realpathSync } from 'node:fs';
import { test, spyOn, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runCheckPlan } from '#cli/engine/run/checks.ts';
import { FIXER_CHECK } from '#tests/config/engine/run.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { listAlwaysSelected } from '#cli/manifests/select.ts';
import { listRepositoryFiles } from '#cli/repository/read.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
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
    await openSession(sandbox.path);
    expect(request).not.toHaveBeenCalled();
});

test('a session downloads the missing Swift grammar for a listing that its caller passes', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'App.swift': 'import Foo\n',
    });
    await using cache = await testdir();
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: cache.path });
    using request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.reject(new Error('The test serves no download.')), {
            preconnect: fetch.preconnect,
        }),
    );
    const root = realpathSync(sandbox.path);
    const listing = await listRepositoryFiles({ root, sources: new Map(), texts: new WeakMap(), values: new Map() });
    const refusal = await captureRejection(openSession(sandbox.path, { listing }));
    expect(request).toHaveBeenCalled();
    expect(refusal).toMatchObject({ name: 'GspotError' });
});

test('a resource that a check pushes after the fixes is released once, by the session that the run started from', async () => {
    const tool = [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts')];
    const fixer = { ...FIXER_CHECK, command: tool, fix: [...tool, '--exit', '3'] };
    await using sandbox = await createGitSandbox({
        'gspot.toml': stringify({ configurations: [], command_check: [fixer] }),
        'source.txt': 'original',
    });
    const released: string[] = [];
    const fixedSessions = new DisposableStack();
    const runFixingSession = async (): Promise<string[]> => {
        using session = await openSession(sandbox.path);
        await runCheckPlan(session, {
            generation: CHECK_GENERATION,
            only: ['sandbox/fixer'],
            fix: true,
            selectCheckCode: () => ({
                check: (fixed) => {
                    fixed.resources.push({
                        [Symbol.dispose]: () => {
                            released.push('resource');
                        },
                    });
                    fixedSessions.use(fixed);
                    return [];
                },
            }),
        });
        fixedSessions.dispose();
        return [...released];
    };
    expect(await runFixingSession()).toStrictEqual([]);
    expect(released).toStrictEqual(['resource']);
});
