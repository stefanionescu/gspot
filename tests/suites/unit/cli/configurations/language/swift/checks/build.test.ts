import { testdir } from 'testdirs';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import { sep, join, posix, relative } from 'node:path';
import { runGitStep } from '#tests/setup/system/git.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { prepareSwiftCheck } from '#tests/setup/cli/swift.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { isMacos, isWindows } from '#tests/setup/system/platform.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { matchFields, captureRejection } from '#tests/setup/cli/matchers.ts';
import { MACOS_PRIVATE_PATH } from '#cli/config/configurations/swift/build.ts';
import { planSwiftBuild } from '#cli/configurations/language/swift/checks/cache.ts';
import { SWIFT_VALUE_SOURCE, SWIFT_LANGUAGE_PACKAGE } from '#tests/config/setup/languages.ts';
import { getBuiltInCheck, runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

import {
    PRIVATE_MAIN_FINDING,
    COPIED_SOURCE_FINDING,
    FAILED_BUILD_FINDINGS,
    PRIVATE_OTHER_FINDING,
} from '#tests/config/configurations/language/swift.ts';

test.skipIf(isWindows)('compiler: a failed Swift build without source errors exits 2', async () => {
    using resources = new DisposableStack();

    await using sandbox = await createGitSandbox({});

    await using prepared = await prepareSwiftCheck(sandbox, 'swift/build', {
        'Main.swift': SWIFT_VALUE_SOURCE,
        'Package.swift': SWIFT_LANGUAGE_PACKAGE,
    });

    resources.use(
        fakeCommands().mockResolvedValue({
            code: 7,
            stdout: 'Compiler startup failed',
            stderr: 'Permission denied',
            end: 'exited',
            duration: 1,
        }),
    );

    const failed = await runSandboxChecks(prepared.session, { only: ['swift/build'] });

    expect(failed.report.exitCode).toBe(2);
    expect(failed.report.checks).toMatchObject([
        {
            check: 'swift/build',
            status: 'error',
            findings: [],
            note: expect.stringContaining('Compiler startup failed\nPermission denied') as string,
        },
    ]);
});

test.skipIf(isWindows)(
    'compiler: a later Swift session reads a failed build after an earlier successful build',
    async () => {
        using resources = new DisposableStack();

        await using sandbox = await createGitSandbox({});

        await using prepared = await prepareSwiftCheck(sandbox, 'swift/build');

        const first = prepared.planned;

        resources.use(
            fakeCommands()
                .mockResolvedValueOnce({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 })
                .mockResolvedValue({
                    code: 1,
                    stdout: '',
                    stderr: `${sandbox.path}/Main.swift:4:2: error: Missing value`,
                    end: 'exited',
                    duration: 1,
                }),
        );

        expect(await getBuiltInCheck('swift/build')(prepared.session, first)).toStrictEqual([]);
        expect(await getBuiltInCheck('swift/build')(prepared.session, first)).toStrictEqual([]);
        expect(await runSandboxCheck(sandbox.path, 'swift/build')).toStrictEqual(
            FAILED_BUILD_FINDINGS.map((finding) => matchFields(finding)),
        );
    },
);

test.skipIf(isWindows)(
    'compiler: swift/build refuses a response file outside the compiler cache and writes its log only with one inside',
    async () => {
        using resources = new DisposableStack();

        await using sandbox = await createGitSandbox({});

        await using prepared = await prepareSwiftCheck(sandbox, 'swift/build', {
            'external-response': 'external bytes must not enter a compiler log',
        });

        const planned = prepared.planned;
        const plan = planSwiftBuild(prepared.session, planned);

        const spawn = fakeCommands().mockResolvedValue({
            code: 0,
            stdout: `swiftc @${join(sandbox.path, 'external-response')}`,
            stderr: '',
            end: 'exited',
            duration: 1,
        });
        const run = resources.use(spawn);

        const buildError = await captureRejection(getBuiltInCheck('swift/build')(prepared.session, planned));
        const relativeResponse = relative(plan.folder, join(sandbox.path, 'external-response'));
        const external = sep === '/' ? relativeResponse : relativeResponse.split(sep).join('/');
        expect(buildError).toMatchObject({ name: 'GspotError', code: 'filesystem' });
        expect(buildError.message).toContain(external);
        expect(existsSync(plan.log)).toBe(false);
        const response = join(plan.folder, 'sources');
        await writeFile(response, 'Sources/Main.swift\nSources/Owner.swift\n');
        run.mockResolvedValue({ code: 0, stdout: `swiftc @${response}`, stderr: '', end: 'exited', duration: 1 });
        expect(await runSandboxCheck(sandbox.path, 'swift/build')).toStrictEqual([]);
        expect(await readFile(plan.log, 'utf8')).toBe('swiftc Sources/Main.swift Sources/Owner.swift\n');
    },
);

test.skipIf(isWindows)(
    'compiler: a Swift source path outside the root drops the macOS /private prefix and is named from the root',
    async () => {
        await using sandbox = await createGitSandbox({});
        await using _prepared = await prepareSwiftCheck(sandbox, 'swift/build', { 'Main.swift': SWIFT_VALUE_SOURCE });
        using _build = fakeCommands().mockResolvedValue({
            code: 1,
            stdout: '',
            stderr: '/private/var/folders/project/Main.swift:4:2: error: Missing value\n/var/folders/project/Other.swift:5:3: error: Unknown name',
            end: 'exited',
            duration: 1,
        });
        const posixSandboxPath = sep === '/' ? sandbox.path : sandbox.path.split(sep).join('/');
        const outside = posix.relative(
            posixSandboxPath.replaceAll(
                MACOS_PRIVATE_PATH,
                (_match, before: string, folder: string) => `${before}/${folder}/`,
            ),
            '/var/folders/project',
        );
        expect(await runSandboxCheck(sandbox.path, 'swift/build')).toStrictEqual([
            matchFields({ ...PRIVATE_MAIN_FINDING, file: `${outside}/Main.swift` }),
            matchFields({ ...PRIVATE_OTHER_FINDING, file: `${outside}/Other.swift` }),
        ]);
    },
);

test.skipIf(isWindows)(
    'compiler: a Swift message that names a copied source file names it relative to the root',
    async () => {
        await using sandbox = await createGitSandbox({});
        await using _prepared = await prepareSwiftCheck(sandbox, 'swift/build', { 'Main.swift': SWIFT_VALUE_SOURCE });
        using _build = fakeCommands().mockImplementation((_command, options) =>
            Promise.resolve({
                code: 1,
                stdout: '',
                stderr: `${options.cwd}/Main.swift:4:2: error: Missing value from ${options.cwd}/Other.swift`,
                end: 'exited',
                duration: 1,
            }),
        );
        expect(await runSandboxCheck(sandbox.path, 'swift/build')).toStrictEqual([matchFields(COPIED_SOURCE_FINDING)]);
    },
);

test.skipIf(isWindows)(
    'swift/build preserves replacement tokens in checkout paths when reporting copied source files',
    async () => {
        await using parent = await testdir();
        await using sandbox = await testdir({}, { dirname: join(parent.path, 'literal-$&') });
        runGitStep(sandbox.path, ['init', '--quiet']);
        await using resources = new AsyncDisposableStack();
        resources.use(await prepareSwiftCheck(sandbox, 'swift/build', { 'Main.swift': SWIFT_VALUE_SOURCE }));
        resources.use(
            fakeCommands().mockImplementation((_command, options) =>
                Promise.resolve({
                    code: 0,
                    stdout: '',
                    stderr: `${options.cwd}/Main.swift:4:2: error: Missing value`,
                    end: 'exited',
                    duration: 1,
                }),
            ),
        );
        const findings = await runSandboxCheck(sandbox.path, 'swift/build');
        expect(findings).toStrictEqual([
            matchFields({
                check: 'swift/build',
                file: 'Main.swift',
                line: 4,
                column: 2,
                rule: 'compiler',
                message: 'Missing value',
            }),
        ]);
    },
);

test.skipIf(!isMacos)(
    'compiler: an Xcode build reports the warnings of repository files, leaves package warnings out, and builds from clean after a run with warnings',
    async () => {
        using resources = new DisposableStack();

        await using sandbox = await createGitSandbox({});

        await using prepared = await prepareSwiftCheck(sandbox, 'swift/build', {
            'Main.swift': SWIFT_VALUE_SOURCE,
            'gspot.toml': buildSandboxSettings(['swift', 'xcode'], {
                tables: '[swift]\nxcode_project = "App.xcodeproj"\nxcode_scheme = "App"\n',
            }),
        });

        const warned = [
            `${sandbox.path}/Main.swift:2:5: warning: variable 'count' was never used`,
            '/DerivedData/SourcePackages/checkouts/library/Sources/Library.swift:9:1: warning: unused result',
        ].join('\n');
        const run = resources.use(
            fakeCommands().mockResolvedValue({ code: 0, stdout: warned, stderr: '', end: 'exited', duration: 1 }),
        );

        expect(await runSandboxCheck(sandbox.path, 'swift/build')).toStrictEqual([
            matchFields({ file: 'Main.swift', line: 2, column: 5, rule: 'compiler' }),
        ]);
        expect(run.mock.calls.at(-1)?.[0]).not.toContain('clean');

        run.mockResolvedValue({ code: 0, stdout: '', stderr: '', end: 'exited', duration: 1 });
        expect(await runSandboxCheck(sandbox.path, 'swift/build')).toStrictEqual([]);
        expect(run.mock.calls.at(-1)?.[0]).toContain('clean');

        expect(await runSandboxCheck(sandbox.path, 'swift/build')).toStrictEqual([]);
        expect(run.mock.calls.at(-1)?.[0]).not.toContain('clean');
    },
);
