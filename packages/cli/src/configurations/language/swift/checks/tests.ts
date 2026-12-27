import { isUtf8 } from 'node:buffer';
import { realpathSync } from 'node:fs';
import { CheckStop } from '#cli/system/errors.ts';
import { getTable } from '#cli/settings/tables.ts';
import type { FileSystem } from '#cli/types/system.ts';
import type { ToolFolders } from '#cli/types/tools.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import type { TableSettings } from '#cli/types/settings.ts';
import { PACKAGE_SWIFT } from '#cli/config/parsers/projects.ts';
import { MAX_PERCENTAGE } from '#cli/config/settings/fields.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { buildRootRelativePath } from '#cli/engine/outputs/paths.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { formatToolOutput } from '#cli/engine/run/tool-runs/failures.ts';
import { planSwiftBuild } from '#cli/configurations/language/swift/checks/cache.ts';
import { runSwiftBuild } from '#cli/configurations/language/swift/checks/runners.ts';
import { sep, join, posix, resolve, basename, relative, isAbsolute } from 'node:path';
import type { CheckCode, CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { SCRATCH_PATH_FLAG, MACOS_PRIVATE_PATH } from '#cli/config/configurations/swift/build.ts';
import type { CoverageRun, CoverageOutput, SwiftBuildPlan } from '#cli/types/configurations/language.ts';
import { xccovSchema, swiftCoverageSchema, packageDescriptionSchema } from '#cli/schemas/configurations.ts';

import {
    XCCOV_COMMAND,
    COVERAGE_RULE,
    COVERAGE_BUNDLE,
    SWIFT_TEST_NAME,
    FAILED_TEST_RULE,
    TEST_TARGET_TYPE,
    APP_TARGET_SUFFIX,
    FAILED_BUILD_NOTE,
    SWIFT_PACKAGE_NAME,
    SWIFT_TARGET_MODULE,
    SWIFT_TESTS_MESSAGE,
    TEST_RUNNER_MESSAGE,
    XCTEST_FAILURE_LINE,
    XCODE_COVERAGE_FLAGS,
    SWIFT_CODECOV_COMMAND,
    SWIFT_DESCRIBE_COMMAND,
    SWIFT_TEST_EXPLANATIONS,
    MISSING_COVERAGE_MESSAGE,
    SWIFT_TESTING_FAILURE_LINE,
} from '#cli/config/configurations/swift/tests.ts';

function findFailureFile(planned: PlannedCheck, file: string, { root, cwd }: ToolFolders): string | undefined {
    const restored = file.replaceAll(
        MACOS_PRIVATE_PATH,
        (_match, before: string, folder: string) => `${before}/${folder}/`,
    );
    if (isAbsolute(restored)) {
        const restoredRoot = root.replaceAll(
            MACOS_PRIVATE_PATH,
            (_match, before: string, folder: string) => `${before}/${folder}/`,
        );
        return buildRootRelativePath(restored, cwd, sep === '/' ? restoredRoot : restoredRoot.split(sep).join('/'));
    }
    const isTest = buildPathMatcher(planned.scope.settings.test_files);
    const matches = planned.files.filter((file) => isTest(file.path) && basename(file.path) === restored);
    return matches.length === 1 ? matches[0]?.path : undefined;
}

function parseFailureLine(planned: PlannedCheck, line: string, folders: ToolFolders): CheckFinding | undefined {
    const groups = (XCTEST_FAILURE_LINE.exec(line) ?? SWIFT_TESTING_FAILURE_LINE.exec(line))?.groups;
    if (groups === undefined) return undefined;
    const file = findFailureFile(planned, groups['file'] ?? '', folders);
    if (file === undefined) return undefined;
    return {
        file,
        line: Number(groups['line']),
        ...(groups['column'] !== undefined && { column: Number(groups['column']) }),
        rule: FAILED_TEST_RULE,
        message: groups['message'] ?? '',
    };
}

/**
Report the failed tests of a test run that exited with an error.

@throws CheckStop with `message` when the output names no failed test.
*/
function parseFailedTests(
    planned: PlannedCheck,
    tested: { stdout: string; stderr: string },
    run: ToolFolders & { message: string },
): CoverageRun {
    const lines = new Set(`${tested.stdout}\n${tested.stderr}`.split('\n'));
    const failures = [...lines].flatMap((line) => parseFailureLine(planned, line, run) ?? []);
    if (failures.length === 0) throw new CheckStop('error', run.message);
    return { targets: [], failures };
}

async function measurePackageCoverage(
    session: CheckSession,
    planned: PlannedCheck,
    {
        plan,
        fileSystem,
        folders,
    }: { plan: Extract<SwiftBuildPlan, { kind: 'package' }>; fileSystem: FileSystem; folders: ToolFolders },
): Promise<CoverageRun> {
    const { cwd } = folders;
    const tested = await runCheckTool(session, planned, plan.testArguments, { cwd });
    if (tested.code !== 0)
        return parseFailedTests(planned, tested, {
            ...folders,
            message: formatToolOutput(tested, SWIFT_TESTS_MESSAGE),
        });
    const reported = await runCheckTool(session, planned, [...SWIFT_CODECOV_COMMAND, SCRATCH_PATH_FLAG, plan.scratch], {
        cwd,
        exitCodes: [],
    });
    const described = await runCheckTool(session, planned, SWIFT_DESCRIBE_COMMAND, { cwd, exitCodes: [] });
    const reportPath = reported.stdout.trim();
    const coveragePath = relative(plan.folder, reportPath);
    const coverage = fileSystem.read(sep === '/' ? coveragePath : coveragePath.split(sep).join('/'));
    const text = coverage !== undefined && isUtf8(coverage.bytes) ? coverage.bytes.toString('utf8') : undefined;
    if (text === undefined) throw new CheckStop('error', MISSING_COVERAGE_MESSAGE);
    return { ...parseSwiftCoverage(text, described.stdout, cwd), failures: [] };
}

async function measureXcodeCoverage(
    session: CheckSession,
    planned: PlannedCheck,
    plan: SwiftBuildPlan,
    folders: ToolFolders,
): Promise<CoverageRun> {
    const { cwd } = folders;
    const bundle = join(plan.folder, COVERAGE_BUNDLE);
    const tested = await runCheckTool(session, planned, [...plan.testArguments, ...XCODE_COVERAGE_FLAGS, bundle], {
        cwd,
    });
    if (tested.code !== 0)
        return parseFailedTests(planned, tested, {
            ...folders,
            message: `Cannot measure coverage because the test run exited ${String(tested.code)}: ${formatToolOutput(tested, TEST_RUNNER_MESSAGE)}`,
        });
    const viewed = await runCheckTool(session, planned, [...XCCOV_COMMAND, bundle], { cwd, exitCodes: [] });
    return { ...parseToolOutput('xccov', viewed.stdout, xccovSchema), failures: [] };
}

async function measureCoverage(session: CheckSession, planned: PlannedCheck): Promise<CoverageRun> {
    const plan = planSwiftBuild(session, planned);
    const { code, fileSystem, source } = await runSwiftBuild(session, planned, plan, { clean: false });
    if (code !== 0) throw new CheckStop('skipped', FAILED_BUILD_NOTE);
    const folders = { root: source, cwd: join(source, planned.scope.path) };
    fileSystem.deleteTree(COVERAGE_BUNDLE);
    return plan.kind === 'package'
        ? await measurePackageCoverage(session, planned, { plan, fileSystem, folders })
        : await measureXcodeCoverage(session, planned, plan, folders);
}

function listCoverageShortfalls(
    output: CoverageOutput,
    settings: Pick<TableSettings<'coverage'>, 'min_line_percent' | 'swift_target'>,
): string[] {
    const limits = [
        ...settings.swift_target,
        ...output.targets
            .filter((target) =>
                settings.swift_target.every(
                    (limit) => !(target.name === limit.name || target.name === `${limit.name}${APP_TARGET_SUFFIX}`),
                ),
            )
            .map((target) => ({ name: target.name, min_line_percent: settings.min_line_percent })),
    ];
    return limits.flatMap((limit) => {
        const target = output.targets.find(
            (each) => each.name === limit.name || each.name === `${limit.name}${APP_TARGET_SUFFIX}`,
        );
        if (target === undefined) return [`The coverage report has no target named ${limit.name}.`];
        const covered = Math.floor(target.lineCoverage * MAX_PERCENTAGE);
        return covered >= limit.min_line_percent
            ? []
            : [
                  `${limit.name} covers ${String(covered)}% of its lines, under the limit of ${String(limit.min_line_percent)}%.`,
              ];
    });
}

function parseSwiftCoverage(text: string, packageText: string, folder: string): CoverageOutput {
    const report = parseToolOutput(SWIFT_TEST_NAME, text, swiftCoverageSchema);
    const description = parseToolOutput(SWIFT_PACKAGE_NAME, packageText, packageDescriptionSchema);
    const root = realpathSync(folder);
    const measured = new Map(
        report.data
            .flatMap((coverageExport) => coverageExport.files)
            .map((file) => [file.filename, file.summary.lines]),
    );
    return {
        targets: description.targets
            .filter((target) => target.type !== TEST_TARGET_TYPE && target.module_type === SWIFT_TARGET_MODULE)
            .flatMap((target) => {
                const lines = target.sources.flatMap((source) => {
                    const file = measured.get(resolve(root, target.path, source));
                    return file === undefined ? [] : [file];
                });
                if (lines.length === 0)
                    throw new CheckStop(
                        'error',
                        `The Swift coverage report has no source lines for target ${target.name}.`,
                    );
                const count = lines.reduce((total, line) => total + line.count, 0);
                const covered = lines.reduce((total, line) => total + line.covered, 0);
                return { name: target.name, lineCoverage: count === 0 ? 1 : covered / count };
            }),
    };
}

async function checkSwiftTests(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const settings = getTable(planned.scope.settings, 'coverage');
    const report = await measureCoverage(session, planned);
    if (report.failures.length > 0) return report.failures;
    return listCoverageShortfalls(report, settings).map((text) => ({
        file: getTable(planned.scope.settings, 'swift').xcode_project ?? posix.join(planned.scope.path, PACKAGE_SWIFT),
        line: 1,
        rule: COVERAGE_RULE,
        message: text,
    }));
}

export const SWIFT_TESTS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'swift/tests': { check: checkSwiftTests, explanations: SWIFT_TEST_EXPLANATIONS },
};
