import type { RuleExplanations } from '#cli/types/tools.ts';

// skip-reasons check
export const DISABLED_TEST_MESSAGE =
    'Explain why this test is disabled in its reason argument or availability annotation.';
export const DISABLED_TEST_RULE = 'disabled';
export const REASON_COMMENT_LINE = /^\s*\/\/\s*\S{3,}/u;
export const REASON_GROUP_INDEX = 3;
export const SKIP_REASON_ARGUMENT = new Map([
    ['XCTSkip', 0],
    ['XCTSkipIf', 1],
    ['XCTSkipUnless', 1],
    ['.enabled', 0],
    ['ConditionTrait.enabled', 0],
    ['Testing.ConditionTrait.enabled', 0],
    ['.disabled', 0],
    ['ConditionTrait.disabled', 0],
    ['Testing.ConditionTrait.disabled', 0],
]);
export const SWIFT_STRING_LITERAL = /^(#*)("""|")([\s\S]*)\2\1$/u;
export const XCTEST_PREFIX = /^XCTest\./u;

// tests check
export const APP_TARGET_SUFFIX = '.app';
export const COVERAGE_BUNDLE = 'coverage.xcresult';
export const COVERAGE_RULE = 'coverage';
export const FAILED_BUILD_NOTE = 'The Swift build failed; swift/build reports it.';
export const FAILED_TEST_RULE = 'failed-test';
export const MISSING_COVERAGE_MESSAGE = 'Swift produced no UTF-8 coverage report at its reported path.';
export const SWIFT_CODECOV_COMMAND = ['swift', 'test', '--show-codecov-path'] as const;
export const SWIFT_DESCRIBE_COMMAND = ['swift', 'package', 'describe', '--type', 'json'] as const;
export const SWIFT_PACKAGE_NAME = 'swift package';
export const SWIFT_TARGET_MODULE = 'SwiftTarget';
export const SWIFT_TESTING_FAILURE_LINE =
    /Test .+? recorded an issue at (?<file>.+?):(?<line>\d+):(?<column>\d+): (?<message>.+)$/u;
export const SWIFT_TESTS_MESSAGE = 'Swift tests failed';
export const SWIFT_TEST_EXPLANATIONS = {
    [FAILED_TEST_RULE]: {
        description: 'Each Swift test passes.',
        why: 'A failing test shows a behavior that the change broke.',
        fix: 'Fix the code or the test at the reported line.',
        example: 'An `XCTAssertEqual` that fails reports `failed-test` at its line.',
    },
    [COVERAGE_RULE]: {
        description:
            'Each target covers at least `coverage.min_line_percent` of its lines, or the limit of its `[[coverage.swift_target]]` record.',
        why: 'Lines that no test runs can break without a failing test.',
        fix: 'Add tests for the lines that no test runs.',
        example: 'A target at 62 percent with a limit of 70 reports `coverage`.',
    },
} as const satisfies RuleExplanations;
export const SWIFT_TEST_NAME = 'swift test';
export const TEST_RUNNER_MESSAGE = 'The test runner printed no error output.';
export const TEST_TARGET_TYPE = 'test';
export const XCCOV_COMMAND = ['xcrun', 'xccov', 'view', '--report', '--json'] as const;
export const XCODE_COVERAGE_FLAGS = ['-enableCodeCoverage', 'YES', '-resultBundlePath'] as const;
export const XCTEST_FAILURE_LINE = /^(?<file>.+?):(?<line>\d+): error: -\[.+?\] : (?<message>.+)$/u;
