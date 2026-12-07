import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import type { RunResult } from '#cli/types/engine.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { isMacos, isWindows } from '#tests/setup/system/platform.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { testdir, createFileTree, type TestdirResult } from 'testdirs';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { rm, mkdir, symlink, readFile, writeFile } from 'node:fs/promises';
import { prepareSwiftCheck, redirectCacheFolder } from '#tests/setup/cli/swift.ts';
import { planSwiftBuild } from '#cli/configurations/language/swift/checks/cache.ts';
import { XCTEST_SOURCE, SWIFT_PACKAGE_HEADER } from '#tests/config/setup/languages.ts';
import { runSandboxCheck, planSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

import {
    XCTEST_TABLES,
    COVERAGE_LIMIT_CASES,
    SWIFT_PACKAGE_COVERAGE_FILES,
    SWIFT_PACKAGE_COVERAGE_TARGETS,
} from '#tests/config/configurations/language/swift.ts';

async function runXcodeCoverage(
    sandbox: TestdirResult,
    options: { tables: string; xcodebuild: string[]; xcrun: string[] },
): Promise<RunResult> {
    await writeXcodeProject(sandbox, options);
    return await runSandboxChecks(sandbox.path, { stage: 'push', only: ['swift/tests'] });
}

async function writeXcodeProject(
    sandbox: TestdirResult,
    options: { tables: string; xcodebuild: string[]; xcrun: string[] },
): Promise<void> {
    await createFileTree(sandbox.path, {
        'gspot.toml': buildSandboxSettings(['swift', 'xcode'], { tables: options.tables }),
        'ExampleTests.swift': XCTEST_SOURCE,
        'Example.xcodeproj/project.pbxproj': '',
    });
    await writeProgramCommand(sandbox.path, 'node_modules/.bin/xcodebuild', 'fakes/xcodebuild', ...options.xcodebuild);
    await writeProgramCommand(sandbox.path, 'node_modules/.bin/xcrun', 'fakes/tool', ...options.xcrun);
}

test.skipIf(!isMacos).each([
    {
        name: 'an XCTest',
        line: 'ExampleTests.swift:3: error: -[ExampleTests testValue] : Expected true.',
        position: { line: 3 },
    },
    {
        name: 'a Swift Testing',
        line: 'Test value() recorded an issue at ExampleTests.swift:4:8: Expected true.',
        position: { line: 4, column: 8 },
    },
])('$name failure reports failed-test at its source position and runs no xccov', async ({ line, position }) => {
    await using sandbox = await createGitSandbox({});
    await using _cache = await redirectCacheFolder();
    await writeXcodeProject(sandbox, {
        tables: XCTEST_TABLES,
        xcodebuild: ['--exit', '65', '--failure', line],
        xcrun: ['--write', 'viewed.txt=viewed'],
    });
    expect(await runSandboxCheck(sandbox.path, 'swift/tests')).toMatchObject([
        { rule: 'failed-test', file: 'ExampleTests.swift', ...position, message: 'Expected true.' },
    ]);
    const session = await openSession(sandbox.path);
    const { folder } = planSwiftBuild(session, planSandboxCheck(session, 'swift/tests'));
    expect(existsSync(join(folder, 'source/viewed.txt'))).toBe(false);
});

test.skipIf(!isMacos)('xccov output without targets stops swift/tests with an error', async () => {
    await using sandbox = await createGitSandbox({});
    await using _cache = await redirectCacheFolder();
    const result = await runXcodeCoverage(sandbox, { tables: XCTEST_TABLES, xcodebuild: [], xcrun: ['--line', '{}'] });
    expect(result.report.checks).toMatchObject([
        { check: 'swift/tests', status: 'error', note: expect.any(String) as string },
    ]);
});

test.skipIf(!isMacos)(
    'swift/tests: XCTest coverage refuses an external result link and removes a previous result bundle',
    async () => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['swift', 'xcode'], { tables: XCTEST_TABLES }),
            'ExampleTests.swift': XCTEST_SOURCE,
            'Example.xcodeproj/project.pbxproj': '',
        });
        await using outside = await testdir();
        await using _cache = await redirectCacheFolder();

        const files = {
            tables: XCTEST_TABLES,
            xcodebuild: ['--refuse-previous-bundle', '--mark-tested'],
            xcrun: ['--line', JSON.stringify({ targets: [{ name: 'Example', lineCoverage: 1 }] })],
        };
        const session = await openSession(sandbox.path);
        const cache = planSwiftBuild(session, planSandboxCheck(session, 'swift/tests')).folder;
        await writeFile(join(outside.path, 'authored.txt'), 'preserved');
        await mkdir(cache, { recursive: true });
        const bundle = join(cache, 'coverage.xcresult');
        await symlink(outside.path, bundle, 'dir');
        const refused = await runXcodeCoverage(sandbox, files);
        expect(refused.report.exitCode).toBe(2);
        expect(refused.report.checks[0]?.note).toContain('coverage.xcresult');
        expect(await readFile(join(outside.path, 'authored.txt'), 'utf8')).toBe('preserved');
        expect(existsSync(join(cache, 'source/tested.txt'))).toBe(false);
        await rm(bundle);
        await mkdir(join(bundle, 'data'), { recursive: true });
        await writeFile(join(bundle, 'data/previous'), 'old result', { mode: 0o444 });
        const corrected = await runXcodeCoverage(sandbox, files);
        expect(corrected.report.exitCode, JSON.stringify(corrected.report)).toBe(0);
        expect(existsSync(bundle)).toBe(false);
        expect(await readFile(join(cache, 'source/tested.txt'), 'utf8')).toBe('tested');
    },
);

test.skipIf(isWindows)(
    'Swift package coverage runs swift test, reads the custom target paths, and applies every target limit',
    async () => {
        await using sandbox = await createGitSandbox({});
        await using _cache = await redirectCacheFolder();
        const reportPath = join(sandbox.path, 'coverage-input.json');
        await createFileTree(sandbox.path, {
            'gspot.toml': buildSandboxSettings(['swift'], {
                tables: '[coverage]\nmin_line_percent = 0\n[[coverage.swift_target]]\nname = "Core"\nmin_line_percent = 51\n[[coverage.swift_target]]\nname = "API"\nmin_line_percent = 67\n',
            }),
            'Package.swift': SWIFT_PACKAGE_HEADER,
            'Custom/Core/First.swift': 'func first() -> Int { 1 }\n',
            'Custom/Core/Second.swift': 'func second() -> Int { 2 }\n',
            'Sources/API/API.swift': 'func request() -> Int { 3 }\n',
            'Tests/CoreTests/CoreTests.swift': 'import XCTest\nfinal class CoreTests: XCTestCase {}\n',
        });
        await writeFile(reportPath, JSON.stringify(SWIFT_PACKAGE_COVERAGE_FILES));
        await writeProgramCommand(
            sandbox.path,
            'node_modules/.bin/swift',
            'fakes/swift',
            '--report',
            reportPath,
            '--targets',
            JSON.stringify({ targets: SWIFT_PACKAGE_COVERAGE_TARGETS }),
            '--',
        );
        const measured = await runSandboxChecks(sandbox.path, { stage: 'push', only: ['swift/tests'] });

        expect(measured.report.checks[0]?.findings.map(({ message }) => message)).toStrictEqual([
            'Core covers 50% of its lines, under the limit of 51%.',
            'API covers 66% of its lines, under the limit of 67%.',
        ]);
        await writeFile(
            reportPath,
            JSON.stringify(SWIFT_PACKAGE_COVERAGE_FILES.filter(({ filename }) => !filename.endsWith('API.swift'))),
        );
        const omitted = await runSandboxChecks(sandbox.path, { stage: 'push', only: ['swift/tests'] });

        expect(omitted.report.checks[0]?.note).toMatch(/\bAPI\b/u);
    },
);

test.skipIf(!isMacos).each([...COVERAGE_LIMIT_CASES])(
    'swift/tests compares each target with the shared and per-target limits: $name',
    async ({ report, tables, expected }) => {
        await using _cache = await redirectCacheFolder();
        await using sandbox = await createGitSandbox({});
        await writeXcodeProject(sandbox, {
            tables: `[swift]\nxcode_project = "Example.xcodeproj"\nxcode_scheme = "Example"\n${tables}`,
            xcodebuild: [],
            xcrun: ['--line', JSON.stringify(report)],
        });
        const findings = await runSandboxCheck(sandbox.path, 'swift/tests');
        expect(findings.map((finding) => finding.message)).toStrictEqual(
            expected.map((pattern) => expect.stringMatching(pattern) as string),
        );
    },
);

test.skipIf(isWindows)('swift/tests skips when the build fails', async () => {
    await using sandbox = await createGitSandbox({});
    await using prepared = await prepareSwiftCheck(sandbox, 'swift/tests');
    using _build = fakeCommands().mockResolvedValue({ code: 1, stdout: '', stderr: '', end: 'exited', duration: 1 });
    const { report } = await runSandboxChecks(prepared.session, { only: ['swift/tests'] });
    expect(report.checks).toMatchObject([{ check: 'swift/tests', status: 'skipped' }]);
});
