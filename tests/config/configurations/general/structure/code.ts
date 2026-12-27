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

// swift import rules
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
