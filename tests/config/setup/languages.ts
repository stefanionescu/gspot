// bash scripts
export const BASH_HEADER = `#!/usr/bin/env bash
#
# Builds the thing.
# Runtime: Bash 4.4+, macOS and Linux.
set -euo pipefail
shopt -s inherit_errexit

`;
export const BROKEN_IF_SCRIPT = 'if then\n';
export const CLEAN_BASH_SCRIPT = `${BASH_HEADER}# main: runs the script.
main() {
    local name="world"
    local greeting="hello \${name}"
    printf '%s\\n' "\${greeting}"
}

main "$@"
`;

// javascript sources
export const EMPTY_DEFAULT_SOURCE = 'export default {};\n';
export const GREETING_SOURCE = 'const greeting="hello";';
export const TERMS_SOURCE = 'export default function Terms() { return null; }\n';

// python projects
export const API_PYPROJECT = `[project]
name = "api"
version = "1.0.0"
`;
export const APP_PYPROJECT = `[project]
name = "app"
version = "1.0.0"
`;
export const EXAMPLE_PYPROJECT = `[project]
name = "example"
version = "1.0.0"
`;
export const FASTAPI_PROJECT = `${EXAMPLE_PYPROJECT}dependencies = ["fastapi"]\n`;
const PYDOCLINT_GOOGLE = '[tool.pydoclint]\nstyle = "google"\n';
export const PYPROJECT = `${EXAMPLE_PYPROJECT}requires-python = ">=3.12"
dependencies = []
`;
export const GOOGLE_PYPROJECT = `${PYPROJECT}
${PYDOCLINT_GOOGLE}`;

// sql functions
export const NOQA_BODY_SAMPLE = {
    path: 'query.sql',
    source: `CREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$
-- noqa: LT01
SELECT 1;
$$;
`,
    line: 2,
} as const;
// The second migration creates app.purge again, which keeps its fingerprint.
export const PURGE_FUNCTIONS = {
    files: {
        'migrations/1_purge.sql': `CREATE FUNCTION app.purge(p_table text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE 'DELETE FROM ' || p_table;
END $$;
CREATE FUNCTION app.empty(p_table text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE 'TRUNCATE ' || p_table;
END $$;
`,
        'migrations/2_purge.sql': `CREATE OR REPLACE FUNCTION app.purge(p_table text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE 'DELETE FROM app.' || p_table;
END $$;
`,
    },
    fingerprints: ['app.empty(text)', 'app.purge(text)'],
} as const;
export const TABLE_COUNT_SQL =
    'CREATE FUNCTION app.count_items() RETURNS bigint LANGUAGE sql AS $$ SELECT count(*) FROM app.items $$;\n';

// sql migrations
export const BANNER_LINE = `-- ${'='.repeat(76)}`;
export const DEPENDENCY_SQL = 'migrations/2_call.sql';
export const SQL_MIGRATION = 'migrations/1_touch.sql';
export const TARGET_SQL = 'migrations/10_define.sql';

// swift sources
export const CLEAN_SWIFT = String.raw`import Foundation

/// Builds the greeting for a person.
public func greeting(for name: String) -> String {
    let person = name.trimmingCharacters(in: .whitespacesAndNewlines)
    if person.isEmpty {
        return "hello"
    }
    return "hello \(person)"
}
`;
export const SWIFT_PACKAGE_HEADER = '// swift-tools-version: 6.0\nimport PackageDescription\n';
export const SWIFT_LANGUAGE_PACKAGE = `${SWIFT_PACKAGE_HEADER}let package = Package(name: "Example", targets: [.target(name: "Example")])
`;
export const SWIFT_PACKAGE = `${SWIFT_PACKAGE_HEADER}let package = Package(name: "Example", targets: [.target(name: "Example", path: ".")])
`;
export const SWIFT_UI_FILES = { 'App.swift': 'import SwiftUI\n' } as const;
export const SWIFT_VALUE_SOURCE = 'let value = 1\n';
export const XCTEST_SOURCE = 'import XCTest\n';

// typescript options
export const STRICT_TYPE_FLAGS = {
    strict: true,
    noFallthroughCasesInSwitch: true,
    noUncheckedIndexedAccess: true,
    noImplicitOverride: true,
    exactOptionalPropertyTypes: true,
    noImplicitReturns: true,
    noPropertyAccessFromIndexSignature: true,
} as const;
export const STRICT_COMPILER_OPTIONS = {
    ...STRICT_TYPE_FLAGS,
    target: 'ES2022',
    module: 'NodeNext',
    moduleResolution: 'NodeNext',
    types: [],
    skipLibCheck: true,
} as const;

// workspaces
export const UNCLOSED_PACKAGES = 'packages: [';

// xcode targets
export const NAMED_TARGET_SOURCE = 'T = {isa = PBXNativeTarget; name = "App Kit";';
export const NATIVE_TARGET_SOURCE = 'T = {isa = PBXNativeTarget;';
