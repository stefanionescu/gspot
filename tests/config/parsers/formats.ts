import { MARKERS } from '#cli/config/parsers/formats.ts';

// json edits
export const JSON_KEY_REMOVAL = {
    text: `{
  "files": ["dist"],
  "stylelint": {
    "extends": "./.stylelintrc.yml"
  }
}
`,
    removed: `{
  "files": ["dist"]
}
`,
} as const;

// managed blocks
export const BLOCK_FORMATS = [
    { path: 'AGENTS.md', ...MARKERS.markdown },
    { path: '.gitignore', ...MARKERS.hash },
] as const;
export const MALFORMED_BLOCKS = [
    { path: 'AGENTS.md', source: '<!-- >>> gspot managed >>> -->\nbody\n' },
    { path: 'AGENTS.md', source: 'body\n<!-- <<< gspot managed <<< -->\n' },
    {
        path: 'AGENTS.md',
        source: `<!-- <<< gspot managed <<< -->
body
<!-- >>> gspot managed >>> -->
`,
    },
    {
        path: 'AGENTS.md',
        source: `<!-- >>> gspot managed >>> -->
<!-- >>> gspot managed >>> -->
body
<!-- <<< gspot managed <<< -->
`,
    },
    {
        path: 'AGENTS.md',
        source: `<!-- >>> gspot managed >>> -->
body
<!-- <<< gspot managed <<< -->
<!-- <<< gspot managed <<< -->
`,
    },
] as const;

// swift tags
export const SWIFT_TAG_CASES = [
    {
        name: 'XCTest import',
        path: 'Examples/Checks.swift',
        source: 'import XCTest\n',
        tag: 'swift-test',
        tagged: true,
    },
    {
        name: 'qualified Testing attribute',
        path: 'Examples/Checks.swift',
        source: '@Testing.Test func checks() {}\n',
        tag: 'swift-test',
        tagged: true,
    },
    {
        name: 'comment and string examples',
        path: 'Examples/Checks.swift',
        source: '// import Testing\nlet example = "@Test"\n',
        tag: 'swift-test',
        tagged: false,
    },
    {
        name: 'TestingSupport import',
        path: 'Examples/Checks.swift',
        source: 'import TestingSupport\n',
        tag: 'swift-test',
        tagged: false,
    },
    {
        name: 'an executable test target',
        path: 'Package.swift',
        source: 'import PackageDescription\nlet package = Package(name: "App", targets: [.testTarget(name: "Checks")])\n',
        tag: 'swift-test-target',
        tagged: true,
    },
    {
        name: 'a comment and a string',
        path: 'Package.swift',
        source: '// .testTarget(name: "Checks")\nlet example = ".testTarget"\n',
        tag: 'swift-test-target',
        tagged: false,
    },
    {
        name: 'SwiftUI import',
        path: 'View.swift',
        source: 'import SwiftUI\n',
        tag: 'swift-import:SwiftUI',
        tagged: true,
    },
    {
        name: 'import of one UIKit class',
        path: 'View.swift',
        source: 'import class UIKit.UIView\n',
        tag: 'swift-import:UIKit',
        tagged: true,
    },
    {
        name: 'UIKit import in a comment',
        path: 'View.swift',
        source: '// import UIKit\n',
        tag: 'swift-import:UIKit',
        tagged: false,
    },
    {
        name: 'SwiftUI import in a string',
        path: 'View.swift',
        source: 'let text = "import SwiftUI"\n',
        tag: 'swift-import:SwiftUI',
        tagged: false,
    },
] as const;
