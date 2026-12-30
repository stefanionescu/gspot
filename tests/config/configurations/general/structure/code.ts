// bare blocks
export const SWIFT_BARE_BLOCKS = `func report(_ value: Int) {
    do {
        print(value)
    }
    do {
        try check(value)
    } catch {
        print(error)
    }
}
do { print(1) }
`;
export const SWIFT_BLOCKS_FIXED = `func report(_ value: Int) {
    print(value)
    do {
        try check(value)
    } catch {
        print(error)
    }
}
print(1)
`;

// function order
export const FUNCTION_ORDER_CASES = [
    {
        name: 'a private function below the public function that calls it is reported',
        path: 'src/rows.ts',
        line: 5,
        message: 'Move parseRow above loadRows.',
        source: `export function loadRows(text: string): string[][] {
    return text.split(' ').map((line) => parseRow(line));
}

function parseRow(line: string): string[] {
    return line.split(',');
}
`,
        corrected: `function parseRow(line: string): string[] {
    return line.split(',');
}

export function loadRows(text: string): string[][] {
    return text.split(' ').map((line) => parseRow(line));
}
`,
    },
    {
        name: 'a helper below the first test of a test file is reported',
        path: 'tests/rows.test.ts',
        line: 7,
        message: 'Move splitRow above the first test.',
        source: `import { expect, test } from 'bun:test';

test.each([['a,b']])('a row splits at each comma', (line) => {
    expect(splitRow(line)).toHaveLength(2);
});

function splitRow(line: string): string[] {
    return line.split(',');
}
`,
        corrected: `import { expect, test } from 'bun:test';

function splitRow(line: string): string[] {
    return line.split(',');
}

test.each([['a,b']])('a row splits at each comma', (line) => {
    expect(splitRow(line)).toHaveLength(2);
});
`,
    },
] as const;
export const FUNCTION_ORDER_PYTHON = `def _strip(value):
    return value.strip()


def load_rows(text):
    return [_split_row(line) for line in text.splitlines()]


def _split_row(line):
    return _strip(line).split(",")


@cache
def _parse_row(line):
    return _strip(line).split(",")


def parse_rows(text):
    return [_parse_row(line) for line in text.splitlines()]


def __getattr__(name):
    raise AttributeError(name)
`;
export const FUNCTION_ORDER_SWIFT = String.raw`private func trim(_ value: String) -> String {
    value.trimmingCharacters(in: .whitespaces)
}

func render(_ value: String) -> String {
    format(trim(value))
}

fileprivate func format(_ value: String) -> String {
    "[\(value)]"
}

fileprivate func quote(_ value: String) -> String {
    "\"\(value)\""
}

public func print(_ value: String) {
    Swift.print(render(quote(value)))
}

struct Report {
    func title() -> String { "Report" }

    private func subtitle() -> String { "Summary" }
}
`;
export const FUNCTION_ORDER_TSX = `export function View() {
    return <p>{label()}</p>;
}
function label(): string {
    return 'Rows';
}
`;
export const FUNCTION_ORDER_TYPESCRIPT = `function first(): number {
    return 1;
}
export const run = () => first();
const late = () => 2;
export default function main(): void {}
function* walk(): Generator<number> {}
export function listed(): void {}
function shared(): void {}
export { shared };
let helper = function (): void {};
export function over(value: string): string;
export function over(value: unknown): unknown {
    return value;
}
class Box {}
const value = 1;
`;
export const LOCAL_DESCRIBE_TS = `describe('report');

function describe(title: string): void {
    console.log(title);
}
`;
export const TEST_FUNCTION_ORDER = `import { describe, expect, it } from 'bun:test';

const splitRow = (line: string): string[] => line.split(',');

describe.skip('rows', () => {
    it('splits at each comma', () => {
        expect(splitRow('a,b')).toHaveLength(2);
    });
});
`;
export const UPPERCASE_PYTHON_FILE = {
    files: {
        'MAIN.PY': `def load_rows(text):
    return [_split_row(line) for line in text.splitlines()]


def _split_row(line):
    return line.split(",")
`,
    },
    findings: [{ file: 'MAIN.PY', line: 5, rule: 'private-below-public' }],
} as const;

// jscpd
export const JSCPD_SCOPE_FINDINGS = [
    {
        file: 'scripts/café.sh',
        line: 3,
        rule: 'clone',
        message: '30 lines repeat scripts/original.sh:7.',
    },
] as const;

// python import rules
export const APP_IMPORT_RULES = `[[import_rule]]
name = "app"
paths = ["app/**"]
can_import = []
[[import_rule]]
name = "host"
paths = ["vendor/host/**"]
`;
export const PYTHON_EXTERNALS = `[python]
externals = { value = ["folder_paths"], reason = "The host application supplies this module at runtime." }

[[import_rule]]
name = "core"
paths = ["src/app/core/**", "src/app/__init__.py"]

[[import_rule]]
name = "storage"
paths = ["src/app/storage/**"]

[[import_rule]]
name = "web"
paths = ["src/app/web/**"]
can_import = ["storage"]
`;
export const VENDOR_IMPORT_RULES = `[[import_rule]]
name = "vendor"
paths = ["imported/**"]
[[import_rule]]
name = "app"
paths = ["app/**"]
`;

// swift import rules
export const IOS_IMPORT_RULES = `[[import_rule]]
name = "core"
paths = ["ios/Core/**"]

[[import_rule]]
name = "shared"
paths = ["Shared/**"]
can_import = []
`;
export const SWIFT_LAYER_RULES = `[[import_rule]]
name = "core"
paths = ["Core/**", "Package.swift"]

[[import_rule]]
name = "feature"
paths = ["Feature/**"]

[[import_rule]]
name = "app"
paths = ["App/**"]
`;
export const SWIFT_PACKAGE_TARGETS = `// swift-tools-version:5.9
import PackageDescription
let package = Package(
    name: "App",
    targets: [
        .target(name: "Core"),
        .target(name: "Feature", dependencies: ["Core"], path: "Sources/FeatureKit"),
        .testTarget(name: "CoreTests", dependencies: ["Core"]),
    ]
)
`;
export const SWIFT_TARGET_RULES = `[[import_rule]]
name = "core"
paths = ["Sources/Core/**"]

[[import_rule]]
name = "feature"
paths = ["Sources/FeatureKit/**"]
`;
export const TOOLS_IMPORT_RULES = `[[import_rule]]
name = "tools"
paths = ["Tools/**"]

[[import_rule]]
name = "app"
paths = ["First Group/**", "Root.swift"]
`;
