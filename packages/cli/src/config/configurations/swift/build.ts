// build cache
export const BUILD_LOCK = 'build.lock';
export const BUILD_LOCK_WAIT_MILLISECONDS = 250;
export const BUILD_LOG = 'build.log';
export const BUILD_SOURCE_FOLDER = 'source';
export const CODE_SIGNING_OFF = 'CODE_SIGNING_ALLOWED=NO';
export const DERIVED_DATA_FLAG = '-derivedDataPath';
export const DERIVED_DATA_FOLDER = 'derived';
export const NO_SWIFT_PROJECT_NOTE = 'Set swift.xcode_project or add Package.swift in this scope.';
export const PACKAGE_INDEX_STORE = 'debug/index/store';
export const PACKAGE_SCRATCH_FOLDER = 'package';
export const ROOT_BUILD_FOLDER = 'root';
export const SCOPE_FOLDER_PREFIX = 'scope-';
export const SCRATCH_PATH_FLAG = '--scratch-path';
export const SWIFT_BUILD_COMMANDS = {
    package: [
        'build',
        '--build-tests',
        '--enable-code-coverage',
        '--enable-index-store',
        '--force-resolved-versions',
        '-Xswiftc',
        '-warnings-as-errors',
        '-v',
    ],
    xcode: [
        'build-for-testing',
        '-enableCodeCoverage',
        'YES',
        '-onlyUsePackageVersionsFromResolvedFile',
        '-disableAutomaticPackageResolution',
    ],
} as const;
export const SWIFT_BUILD_FOLDER = 'swift';
export const SWIFT_PROGRAM = 'swift';
export const SWIFT_TEST_COMMAND = ['test', '--skip-build', '--enable-code-coverage'] as const;
export const XCODEBUILD_PROGRAM = 'xcodebuild';
export const XCODE_DESTINATION_FLAG = '-destination';
export const XCODE_INDEX_STORE = 'Index.noindex/DataStore';
export const XCODE_PROJECT_FLAG = '-project';
export const XCODE_SCHEME_FLAG = '-scheme';
export const XCODE_SCHEME_MESSAGE = 'Set swift.xcode_scheme for the configured Xcode project.';
export const XCODE_TEST_ACTION = 'test-without-building';
export const XCODE_WORKSPACE_FLAG = '-workspace';
export const XCODE_WORKSPACE_SUFFIX = '.xcworkspace';

// build check
export const BUILD_LEVELS: ReadonlySet<string> = new Set(['error']);
export const COMPILER_RULE = 'compiler';
export const MACOS_PRIVATE_PATH = /(?<before>^|[\s=])\/private\/(?<folder>tmp|var)\//gu;
export const MESSAGE_LINE =
    /^(?<file>(?:[A-Za-z]:)?[\\/][^\r\n]+?):(?<line>\d+):(?<column>\d+): (?<level>error|warning): (?<text>.*)$/u;
export const REPORTED_LEVELS: ReadonlySet<string> = new Set(['error', 'warning']);
export const RESPONSE_FILE = /@(?<path>(?:[A-Za-z]:)?[\\/]\S+)/gu;
export const RULE_SUFFIX = /^(?<text>.*\S)\s+\((?<rule>[a-z_]+)\)$/u;
export const SWIFTC_CALL = 'swiftc ';
export const SWIFT_BUILD_NAME = 'Swift build';
export const WARNING_LEVELS: ReadonlySet<string> = new Set(['warning']);
export const XCODE_CLEAN_ACTION = 'clean';
export const XCODE_WARNINGS_MARKER = 'warnings';
