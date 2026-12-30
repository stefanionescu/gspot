// security
export const INSECURE_SWIFT_APIS = `let access = kSecAttrAccessibleAlways
let hash = Insecure.MD5
let older = Insecure.SHA1.hash(data: input)
CC_MD5(input, length, output)
let background = kSecAttrAccessibleAfterFirstUnlock
let strong = SHA256.hash(data: input)
let key = Bundle.main.infoDictionary?["ApiSecret"]
let other = Bundle.main.object(forInfoDictionaryKey: "PrivateKey")
let name = Bundle.main.object(forInfoDictionaryKey: "CFBundleName")
`;
export const LOGGED_SECRETS = String.raw`print("Token refreshed")
print("Signed in with \(token)")
logger.info("Signed in with \(password)")
auditLogger.notice("Signed in with \(credentials.token)")
NSLog("Signed in with \(secret)")
os_log("Signed in with %@", token)
os_log("Signed in with %@", log: auditLogger, type: .info, password)
print("Signed in with \(user.name)")
auditLogger.info("Signed in with \(token, privacy: .public)")
auditLogger.info("Signed in with \(token, privacy: .private)")
`;
export const STORED_SECRETS = `import Foundation
UserDefaults.standard.set(token, forKey: "accessToken")
UserDefaults.standard.set(3, forKey: "sessionCount")
let preferences = UserDefaults.standard
preferences.set(password, forKey: "password")
func save(_ defaults: UserDefaults) {
    defaults.set(token, forKey: "token")
}
let other = DictionaryStore()
other.set(token, forKey: "token")
`;

// swift build
export const COPIED_SOURCE_FINDING = {
    file: 'Main.swift',
    line: 4,
    column: 2,
    rule: 'compiler',
    message: 'Missing value from Other.swift',
} as const;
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
    line: 4,
    column: 2,
    rule: 'compiler',
    message: 'Missing value',
} as const;
export const PRIVATE_OTHER_FINDING = {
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
export const UNUSED_PROPERTY_SOURCE = 'let unused = 1\n';

// swift skip reasons
export const SKIP_REASON_CASES = [
    { body: 'let trait = .enabled(if: false)', missing: true },
    { body: 'let trait = Testing.ConditionTrait.enabled(if: false, "Requires a simulator")', missing: false },

    { body: 'try XCTSkip()', missing: true },
    { body: 'try XCTSkip("   ")', missing: true },
    { body: 'try XCTSkip(nil)', missing: true },
    { body: 'try XCTSkip("CI")', missing: false },
    {
        body: String.raw`try XCTSkip("\n")`,
        missing: true,
    },
    { body: 'print("unrelated long string"); try XCTSkipIf(true, "")', missing: true },
    { body: 'try XCTSkipIf(condition("unrelated long string"))', missing: true },
    { body: 'try XCTSkipUnless(true, "Requires a simulator")', missing: false },
    { body: 'try XCTSkipUnless(true)', missing: true },
    { body: 'service.disabled(if: true)', missing: false },
    { body: 'let trait = .disabled(if: true, "")', missing: true },
    { body: 'let trait = .disabled(if: true, "Requires a simulator")', missing: false },
    { body: '@available(*, unavailable, message: "")\nfunc unavailableTest() {}', missing: true },
    { body: '@available(*, unavailable, message: "Requires a simulator")\nfunc unavailableTest() {}', missing: false },
    {
        body: `// Requires a simulator.
@available(*, unavailable)
func unavailableTest() {}`,
        missing: false,
    },
    {
        body: `let example = "XCTSkip()"
/* XCTSkip() */
// XCTSkip()`,
        missing: false,
    },
] as const;

// swift tests
const EXAMPLE_TARGET_LIMIT = `[[coverage.swift_target]]
name = "Example"
min_line_percent = 80
`;
const SWIFT_TARGET_COVERAGE_OUTPUT = {
    targets: [
        { name: 'App', lineCoverage: 0.6 },
        { name: 'Library', lineCoverage: 0.75 },
    ],
} as const;
export const SWIFT_COVERAGE_LIMIT_CASES = [
    {
        name: 'a named target passes its limit',
        report: { targets: [{ name: 'App.app', lineCoverage: 0.617 }] },
        tables: `[coverage]
min_line_percent = 0
[[coverage.swift_target]]
name = "App"
min_line_percent = 61
reason = "Required target coverage."
`,
        expected: [],
    },
    {
        name: 'a named target misses its limit',
        report: { targets: [{ name: 'App.app', lineCoverage: 0.617 }] },
        tables: `[coverage]
min_line_percent = 0
[[coverage.swift_target]]
name = "App"
min_line_percent = 62
reason = "Required target coverage."
`,
        expected: [/\bApp\b.+\b61%.+\b62%/u],
    },
    {
        name: 'a named target is absent',
        report: { targets: [{ name: 'App.app', lineCoverage: 0.617 }] },
        tables: `[coverage]
min_line_percent = 0
[[coverage.swift_target]]
name = "Widget"
min_line_percent = 10
reason = "Required target coverage."
`,
        expected: [/\bWidget\b/u],
    },
    {
        name: 'a target misses the shared limit',
        report: SWIFT_TARGET_COVERAGE_OUTPUT,
        tables: `[coverage]
min_line_percent = 70
swift_target = []
`,
        expected: [/\bApp\b.+\b60%.+\b70%/u],
    },
    {
        name: 'a named target overrides the shared limit',
        report: SWIFT_TARGET_COVERAGE_OUTPUT,
        tables: `[coverage]
min_line_percent = 70
[[coverage.swift_target]]
name = "App"
min_line_percent = 60
reason = "Required target coverage."
`,
        expected: [],
    },
] as const;
export const SWIFT_COVERAGE_TARGETS = `[coverage]
min_line_percent = 0
[[coverage.swift_target]]
name = "Core"
min_line_percent = 51
[[coverage.swift_target]]
name = "API"
min_line_percent = 67
`;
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
export const XCTEST_TABLES = `${EXAMPLE_TARGET_LIMIT}[swift]
xcode_project = "Example.xcodeproj"
xcode_scheme = "Example"
`;

// swiftlint analyze
export const ANALYZER_EXIT_CASES = [
    { buildCode: 7, analyzerCode: 0, stage: 'build' },
    { buildCode: 0, analyzerCode: 7, stage: 'swiftlint' },
] as const;

// xcode destination
export const SIMULATOR_DESTINATION = 'generic/platform=iOS Simulator';
