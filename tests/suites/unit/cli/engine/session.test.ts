import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { openRunCache } from '#cli/system/cache.ts';
import { openSession } from '#cli/engine/session.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { planChecks } from '#cli/engine/plan/checks.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runCheckPlan } from '#cli/engine/run/checks.ts';
import { FIXER_CHECK } from '#tests/config/engine/run.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { FAKE_TOOL } from '#tests/setup/system/programs.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { listAlwaysSelected } from '#cli/manifests/select.ts';
import { listRepositoryFiles } from '#cli/repository/read.ts';
import { refuseDownloads } from '#tests/setup/system/fakes.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { SWIFT_UI_FILES } from '#tests/config/setup/languages.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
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
    using session = await openSession(sandbox.path);
    const selected = new Set(
        session.scopes.flatMap((scope) => scope.configurations.map((configuration) => configuration.name)),
    );
    expect([...selected].toSorted(compareText)).toStrictEqual(listAlwaysSelected().toSorted(compareText));
});

test('a Swift file without framework or test names needs no grammar', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'App.swift': 'import Foo\n',
    });
    // A SHA-256 test of these bytes fails and downloads the grammar again, so no download shows that no read ran.
    await using cache = await testdir({ 'gspot/grammars/swift.wasm': 'other bytes' });
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: cache.path });
    using request = refuseDownloads();
    using session = await openSession(sandbox.path);
    expect(session.repository.paths.has('App.swift')).toBe(true);
    expect(request).not.toHaveBeenCalled();
});

test('a first parse needs the missing Swift grammar even when the caller supplies a listing', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['swift']),
        ...SWIFT_UI_FILES,
    });
    await using cache = await testdir();
    using _environment = overrideEnvironment({ XDG_CACHE_HOME: cache.path });
    using request = refuseDownloads();
    const listing = await listRepositoryFiles(openRunCache(sandbox.path));
    const refusal = await captureRejection(openSession(sandbox.path, { listing }));
    expect(request).toHaveBeenCalled();
    expect(refusal).toMatchObject({ name: 'GspotError' });
});

test('a resource that a check pushes after the fixes is released once, by the session that the run started from', async () => {
    const tool = FAKE_TOOL;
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

test.each([{ declared: false }, { declared: true }])(
    'Next.js output stays out of ESLint in a workspace member with explicit scope $declared',
    async ({ declared }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['javascript', 'typescript', 'nextjs'], {
                scopes: declared ? [{ path: 'packages/app' }] : [],
            }),
            'package.json': '{"workspaces":["packages/*"]}',
            'packages/app/package.json': '{"name":"app","dependencies":{"next":"1.0.0"}}',
            'packages/app/next-env.d.ts': 'export {};\n',
            'packages/app/next.config.ts': 'export default {};\n',
        });
        using session = await openSession(sandbox.path);
        expect(session.scopes.find(({ path }) => path === 'packages/app')?.origin).toBe(
            declared ? 'gspot.toml' : 'project',
        );
        expect(session.repository.files.find(({ path }) => path.endsWith('next-env.d.ts'))).toMatchObject({
            kind: 'generated',
            kindOrigin: 'nextjs',
        });
        const files = planChecks(session, { stage: 'any', only: ['javascript/eslint'] }).flatMap((planned) =>
            planned.files.map((file) => file.path),
        );
        expect(files).toContain('packages/app/next.config.ts');
        expect(files).not.toContain('packages/app/next-env.d.ts');
    },
);

test('a staged session reads source from its snapshot and tools from the working tree', async () => {
    await using staged = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]), 'version.txt': 'staged' });
    await using workTree = await testdir({ 'version.txt': 'working' });
    using session = await openSession(staged.path, { workTree: workTree.path });
    expect(readTrackedText(session.cache, 'version.txt')).toBe('staged');
    expect(readTrackedText(session.toolCache, 'version.txt')).toBe('working');
});
