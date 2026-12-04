import { CLEAN_SWIFT } from '#tests/config/setup/languages.ts';

// swift sandbox
export const SWIFT_SANDBOX = {
    install: false,
    configurations: ['swift', 'naming'],
    files: { 'Sources/App/Greeting.swift': CLEAN_SWIFT },
} as const;

// swiftlint
export const CAST_SWIFT = `import Foundation

/// Reads a value as text.
public func text(from value: Any) -> NSString {
    value as! NSString
}
`;
export const CORRECTED_PARSER_SOURCE = `/// Parses a sample value.
public func parsed(_ value: String) -> Int {
    Int(value) ?? 0
}
`;
export const PARSER_SOURCE = `public func parsed(_ value: String) -> Int {
    Int(value)! + 42
}
`;
// Three code lines among blank lines, comment-only lines, and a comment marker inside a string.
export const SWIFTLINT_FILE_LENGTH_CASE = {
    file: 'Value.swift',
    source: `// A comment line.

/* A block comment
   that spans lines. */

internal let first = 1


internal let second = "// not a comment"
/// A doc comment.
internal func third() -> Int { first }
`,
    limits: [
        { limit: 2, code: 1, findings: [{ file: 'Value.swift', line: 11, rule: 'file_length' }] },
        { limit: 3, code: 0, findings: [] },
    ],
} as const;
export const SWIFTLINT_PARAMETER_LIMIT_CASE = {
    language: 'swift',
    file: 'example.swift',
    source: `internal func seven(
    value0: Int = 0,
    value1: Int = 0,
    value2: Int = 0,
    value3: Int = 0,
    value4: Int = 0,
    value5: Int = 0,
    value6: Int = 0
) -> Int {
    return value0 + value1 + value2 + value3 + value4 + value5 + value6
}

internal func eight(
    value0: Int = 0,
    value1: Int = 0,
    value2: Int = 0,
    value3: Int = 0,
    value4: Int = 0,
    value5: Int = 0,
    value6: Int = 0,
    value7: Int = 0
) -> Int {
    return value0 + value1 + value2 + value3 + value4 + value5 + value6 + value7
}
`,
    finding: { rule_id: 'function_parameter_count', line: 13 },
    failureStatus: 2,
} as const;
export const XCTEST_SCOPES = [
    { name: 'at the root', scope: '' },
    { name: 'in a scope whose path has a space and #', scope: 'ios # app' },
] as const;
