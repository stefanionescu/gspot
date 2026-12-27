import { existsSync } from 'node:fs';
import { sep, join } from 'node:path';
import { createFileTree } from 'testdirs';
import { test, spyOn, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { isMacos } from '#tests/setup/system/platform.ts';
import * as processes from '#cli/system/processes/stop.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { readCacheFolder } from '#cli/system/environment.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { rm, mkdir, readFile, writeFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { prepareSwiftCheck, redirectCacheFolder } from '#tests/setup/cli/swift.ts';
import { SWIFT_PROJECT_SELECTION_CASES } from '#tests/config/configurations/language/swift.ts';
import { planSwiftBuild, acquireBuildLock } from '#cli/configurations/language/swift/checks/cache.ts';
import { getBuiltInCheck, runSandboxCheck, planSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

import {
    SWIFT_PACKAGE,
    XCTEST_SOURCE,
    SWIFT_VALUE_SOURCE,
    SWIFT_PACKAGE_HEADER,
} from '#tests/config/setup/languages.ts';

async function createLockedFolder(): Promise<string> {
    const folder = join(readCacheFolder(), 'scope');
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, 'build.lock'), '1');
    return folder;
}

test.each([...SWIFT_PROJECT_SELECTION_CASES])(
    'the swift/build plan $name',
    async ({ scope, tables, files, project, argument }) => {
        await using sandbox = await createGitSandbox({
            ...files,
            'gspot.toml': buildSandboxSettings(['swift'], { tables }),
        });

        using session = await openSession(sandbox.path);
        const planned = planSandboxCheck(session, 'swift/build', { scope });
        const plan = planSwiftBuild(session, planned);
        const container = project.endsWith('.xcworkspace') ? '-workspace' : '-project';
        expect(plan.commandArguments[plan.commandArguments.indexOf(container) + 1]).toBe(argument);
    },
);

test.skipIf(!isMacos)(
    'Swift skips without swift.xcode_project or Package.swift, then builds the package once Package.swift exists',
    async () => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['swift']),
            'App.xcodeproj/project.pbxproj': '',
            'ExampleTests/Example.swift': XCTEST_SOURCE,
        });

        using session = await openSession(sandbox.path);
        using _executables = fakeToolExecutables(
            readConfigurations()
                .values()
                .flatMap((configuration) => configuration.tools.map(({ name }) => name))
                .toArray(),
        );
        const result = await runSandboxChecks(session, { only: ['swift/build'] });

        expect(result.report.checks).toMatchObject([
            {
                check: 'swift/build',
                status: 'skipped',
                findings: [],
                note: expect.stringContaining('swift.xcode_project') as string,
            },
        ]);
        await createFileTree(sandbox.path, {
            'Package.swift': SWIFT_PACKAGE_HEADER,
        });
        using checkedSession = await openSession(sandbox.path);
        const packageInput = planSandboxCheck(checkedSession, 'swift/build');
        const plan = planSwiftBuild(checkedSession, packageInput);
        expect(existsSync(plan.folder)).toBe(false);
        expect(plan.kind).toBe('package');
    },
);

test.skipIf(!isMacos)('an Xcode project without a scheme is a settings error', async () => {
    await using sandbox = await createGitSandbox({});
    await using _prepared = await prepareSwiftCheck(sandbox, 'swift/build', {
        'gspot.toml': buildSandboxSettings(['swift'], { tables: '[swift]\nxcode_project = "App.xcodeproj"\n' }),
        'App.xcodeproj/project.pbxproj': '',
    });
    expect(await captureRejection(runSandboxCheck(sandbox.path, 'swift/build'))).toMatchObject({
        name: 'GspotError',
        code: 'settings',
    });
});

test('compiler: a Swift build whose source file is missing names the file and runs no compiler', async () => {
    using resources = new DisposableStack();

    await using sandbox = await createGitSandbox({
        'Package.swift': SWIFT_PACKAGE,
        'gspot.toml': buildSandboxSettings(['swift']),
        'Main.swift': SWIFT_VALUE_SOURCE,
    });
    await using _cache = await redirectCacheFolder();
    using session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'swift/build');
    await rm(join(sandbox.path, 'Main.swift'));
    const run = resources.use(fakeCommands());
    const missingSourceError = await captureRejection(getBuiltInCheck('swift/build')(session, planned));
    expect(missingSourceError).toMatchObject({ name: 'GspotError', code: 'filesystem' });
    expect(missingSourceError.message).toContain('Main.swift');
    expect(run).not.toHaveBeenCalled();
});

test('the Swift build folder lives in the gspot cache and differs between repositories', async () => {
    await using first = await createGitSandbox({});
    await using second = await createGitSandbox({});
    await using _cache = await redirectCacheFolder();
    for (const root of [first.path, second.path])
        await createFileTree(root, { 'gspot.toml': buildSandboxSettings(['swift']), 'Package.swift': SWIFT_PACKAGE });
    using firstSession = await openSession(first.path);
    const firstInput = planSandboxCheck(firstSession, 'swift/build');
    using secondSession = await openSession(second.path);
    const secondInput = planSandboxCheck(secondSession, 'swift/build');
    const folder = planSwiftBuild(firstSession, firstInput).folder;
    expect(folder).not.toBe(planSwiftBuild(secondSession, secondInput).folder);
    expect(folder).toStartWith(readCacheFolder() + sep);
});

test('two copies of one repository that share a work tree share one build folder', async () => {
    const files = { 'gspot.toml': buildSandboxSettings(['swift']), 'Package.swift': SWIFT_PACKAGE };
    await using installed = await createGitSandbox(files);
    await using first = await createGitSandbox(files);
    await using second = await createGitSandbox(files);
    await using _cache = await redirectCacheFolder();
    using session = await openSession(installed.path);
    const installedInput = planSandboxCheck(session, 'swift/build');
    using firstSession = await openSession(first.path, { workTree: installed.path });
    const firstInput = planSandboxCheck(firstSession, 'swift/build');
    using secondSession = await openSession(second.path, { workTree: installed.path });
    const secondInput = planSandboxCheck(secondSession, 'swift/build');
    const firstFolder = planSwiftBuild(firstSession, firstInput).folder;
    const secondFolder = planSwiftBuild(secondSession, secondInput).folder;
    expect(firstFolder).toBe(secondFolder);
    expect(firstFolder).toBe(planSwiftBuild(session, installedInput).folder);
});

test('a build lock holds this process ID until disposal', async () => {
    await using _cache = await redirectCacheFolder();
    const folder = join(readCacheFolder(), 'scope');
    const lock = await acquireBuildLock(folder, undefined);
    expect(await readFile(join(folder, 'build.lock'), 'utf8')).toBe(String(process.pid));
    lock[Symbol.dispose]();
    expect(existsSync(join(folder, 'build.lock'))).toBe(false);
});

test('a build replaces the lock of a stopped process', async () => {
    await using _cache = await redirectCacheFolder();
    const folder = await createLockedFolder();
    using _stopped = spyOn(processes, 'isProcessRunning').mockReturnValue(false);
    using _lock = await acquireBuildLock(folder, undefined);
    expect(await readFile(join(folder, 'build.lock'), 'utf8')).toBe(String(process.pid));
});

test('a build waits for the lock of a running process until the run stops', async () => {
    await using _cache = await redirectCacheFolder();
    const folder = await createLockedFolder();
    using _running = spyOn(processes, 'isProcessRunning').mockReturnValue(true);
    const stopped = await captureRejection(acquireBuildLock(folder, AbortSignal.abort()));
    expect(stopped.name).toBe('AbortError');
    expect(await readFile(join(folder, 'build.lock'), 'utf8')).toBe('1');
});
