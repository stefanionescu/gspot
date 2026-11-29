// swift build
export const FAILED_BUILD_FINDINGS = [
    {
        file: 'Main.swift',
        line: 4,
        column: 2,
        rule: 'compiler',
        message: 'Missing value',
    },
] as const;
export const PRIVATE_MAIN_FINDING = {
    file: '/var/folders/project/Main.swift',
    line: 4,
    column: 2,
    rule: 'compiler',
    message: 'Missing value',
} as const;
export const PRIVATE_OTHER_FINDING = {
    file: '/var/folders/project/Other.swift',
    line: 5,
    column: 3,
    rule: 'compiler',
    message: 'Unknown name',
} as const;

// swift project cache
export const SWIFT_PROJECT_SELECTION_CASES = [
    {
        name: 'keeps an inherited authored project origin',
        scope: 'app',
        tables: `[[scope]]
path = "app"

[swift]
xcode_project = "Root.xcodeproj"
xcode_scheme = "App"

`,
        files: { 'Root.xcodeproj/project.pbxproj': '', 'app/Child.xcodeproj/project.pbxproj': '' },
        project: 'Root.xcodeproj',
        argument: '../Root.xcodeproj',
    },
    {
        name: 'keeps a scoped authored workspace',
        scope: 'app',
        tables: `[[scope]]
path = "app"
swift = { xcode_project = "Choice.xcworkspace", xcode_scheme = "App" }
`,
        files: { 'app/Child.xcodeproj/project.pbxproj': '', 'app/Choice.xcworkspace/contents.xcworkspacedata': '' },
        project: 'app/Choice.xcworkspace',
        argument: 'Choice.xcworkspace',
    },
] as const;

// swift skip reasons
export const SKIP_REASON_CASES = [
    { body: 'let trait = .enabled(if: false)', missing: true },
    { body: 'let trait = Testing.ConditionTrait.enabled(if: false, "Requires a simulator")', missing: false },

    { body: 'try XCTSkip()', missing: true },
    { body: 'try XCTSkip("   ")', missing: true },
    { body: 'try XCTSkip(nil)', missing: true },
    { body: 'try XCTSkip("CI")', missing: false },
    { body: String.raw`try XCTSkip("\n")`, missing: true },
    { body: 'print("unrelated long string"); try XCTSkipIf(true, "")', missing: true },
    { body: 'try XCTSkipIf(condition("unrelated long string"))', missing: true },
    { body: 'try XCTSkipUnless(true, "Requires a simulator")', missing: false },
    { body: 'try XCTSkipUnless(true)', missing: true },
    { body: 'service.disabled(if: true)', missing: false },
    { body: 'let trait = .disabled(if: true, "")', missing: true },
    { body: 'let trait = .disabled(if: true, "Requires a simulator")', missing: false },
    { body: '@available(*, unavailable, message: "")\nfunc unavailableTest() {}', missing: true },
    {
        body: '@available(*, unavailable, message: "Requires a simulator")\nfunc unavailableTest() {}',
        missing: false,
    },
    { body: '// Requires a simulator.\n@available(*, unavailable)\nfunc unavailableTest() {}', missing: false },
    { body: 'let example = "XCTSkip()"\n/* XCTSkip() */\n// XCTSkip()', missing: false },
] as const;

// swift tests
const SWIFT_TARGET_COVERAGE_OUTPUT = {
    targets: [
        { name: 'App', lineCoverage: 0.6 },
        { name: 'Library', lineCoverage: 0.75 },
    ],
} as const;
export const COVERAGE_LIMIT_CASES = [
    {
        name: 'a named target passes its limit',
        report: { targets: [{ name: 'App.app', lineCoverage: 0.617 }] },
        tables: '[coverage]\nmin_line_percent = 0\n[[coverage.swift_target]]\nname = "App"\nmin_line_percent = 61\nreason = "Required target coverage."\n',
        expected: [],
    },
    {
        name: 'a named target misses its limit',
        report: { targets: [{ name: 'App.app', lineCoverage: 0.617 }] },
        tables: '[coverage]\nmin_line_percent = 0\n[[coverage.swift_target]]\nname = "App"\nmin_line_percent = 62\nreason = "Required target coverage."\n',
        expected: [/\bApp\b.+\b61%.+\b62%/u],
    },
    {
        name: 'a named target is absent',
        report: { targets: [{ name: 'App.app', lineCoverage: 0.617 }] },
        tables: '[coverage]\nmin_line_percent = 0\n[[coverage.swift_target]]\nname = "Widget"\nmin_line_percent = 10\nreason = "Required target coverage."\n',
        expected: [/\bWidget\b/u],
    },
    {
        name: 'a target misses the shared limit',
        report: SWIFT_TARGET_COVERAGE_OUTPUT,
        tables: '[coverage]\nmin_line_percent = 70\nswift_target = []\n',
        expected: [/\bApp\b.+\b60%.+\b70%/u],
    },
    {
        name: 'a named target overrides the shared limit',
        report: SWIFT_TARGET_COVERAGE_OUTPUT,
        tables: '[coverage]\nmin_line_percent = 70\n[[coverage.swift_target]]\nname = "App"\nmin_line_percent = 60\nreason = "Required target coverage."\n',
        expected: [],
    },
] as const;
const EXAMPLE_TARGET_LIMIT = '[[coverage.swift_target]]\nname = "Example"\nmin_line_percent = 80\n';
export const SWIFT_PACKAGE_COVERAGE_FILES = [
    { filename: 'Custom/Core/First.swift', summary: { lines: { count: 3, covered: 1 } } },
    { filename: 'Custom/Core/Second.swift', summary: { lines: { count: 1, covered: 1 } } },
    { filename: 'Sources/API/API.swift', summary: { lines: { count: 3, covered: 2 } } },
    { filename: 'Tests/CoreTests/CoreTests.swift', summary: { lines: { count: 2, covered: 2 } } },
] as const;
export const SWIFT_PACKAGE_COVERAGE_TARGETS = [
    {
        name: 'Core',
        path: 'Custom/Core',
        type: 'library',
        module_type: 'SwiftTarget',
        sources: ['First.swift', 'Second.swift'],
    },
    { name: 'API', path: 'Sources/API', type: 'library', module_type: 'SwiftTarget', sources: ['API.swift'] },
    {
        name: 'CoreTests',
        path: 'Tests/CoreTests',
        type: 'test',
        module_type: 'SwiftTarget',
        sources: ['CoreTests.swift'],
    },
    { name: 'Native', path: 'Sources/Native', type: 'library', module_type: 'ClangTarget', sources: ['native.c'] },
] as const;
export const XCTEST_TABLES = `${EXAMPLE_TARGET_LIMIT}[swift]\nxcode_project = "Example.xcodeproj"\nxcode_scheme = "Example"\n`;

// swiftlint analyze
export const ANALYZER_EXIT_CASES = [
    { buildCode: 7, analyzerCode: 0, stage: 'build' },
    { buildCode: 0, analyzerCode: 7, stage: 'swiftlint' },
] as const;
