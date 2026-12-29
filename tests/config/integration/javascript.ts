import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';

// biome
export const BIOME_SAMPLE = {
    check: 'javascript/biome',
    apply: true,
    settings: '[limits.javascript]\nmax_cognitive_complexity = 2\n',
    files: {
        'src/count.js': `export function count(value) {
    if (value) {
        if (value.ready) {
            if (value.id) return 1;
        }
    }
    return 0;
}
`,
    },
    expected: { file: 'src/count.js', line: 1, rule: 'lint/complexity/noExcessiveCognitiveComplexity' },
    corrected: {
        files: { 'src/count.js': 'export function count(value) { return value?.ready && value.id ? 1 : 0; }\n' },
    },
};

// eslint
export const CYCLE_ENTRY = `import { second } from './second.js';

// eslint-disable-next-line acme/no-loops -- reason: the project loads acme.
export const first = second;
`;
export const JAVASCRIPT_MODULE = `// Doubles numbers.

/**
Doubles a number, and returns an infinite number unchanged.

@param {number} value the operand to multiply
@returns {number} twice the value
*/
export function twice(value) {
    if (Number.isNaN(value)) throw new RangeError('A missing number has no double.');
    return Number.isFinite(value) ? value * 2 : value;
}
`;
export const DEBUGGER_SAMPLE = {
    check: 'javascript/eslint',
    files: {
        'src/paused.js': JAVASCRIPT_MODULE.replace('    return Number', '    debugger;\n    return Number'),
    },
    expected: { file: 'src/paused.js', line: 11, rule: 'no-debugger' },
    corrected: { files: { 'src/paused.js': JAVASCRIPT_MODULE } },
};
export const ESLINT_SANDBOX = {
    configurations: ['javascript'],
    files: {
        'package.json':
            '{"name":"example","version":"1.0.0","description":"A JavaScript repository.","private":true,"type":"module","packageManager":"bun@1.4.2"}\n',
        'src/main.js': JAVASCRIPT_MODULE,
    },
} as const;

// jest
export const COVERAGE_THRESHOLD_MESSAGE = 'coverage threshold for lines (80%) not met: ';
// A Watchman query can wait a minute for a temporary project that disappears after one run.
export const JEST_CONFIG = 'module.exports = { watchman: false };\n';
export const JEST_COVERAGE_TABLES = `[coverage]
min_line_percent = 80
min_branch_percent = 80
min_function_percent = 80
min_statement_percent = 80
`;
export const MATH_SOURCE = `function total(values) { let sum = 0; for (const value of values) { if (value > 0) sum += value; } return sum; }
function triple(value) { return value * 3; }
module.exports = { total, triple };
`;
export const JEST_PROJECT_FILES = {
    'jest.config.cjs': JEST_CONFIG,
    'package.json': `${JSON.stringify({ name: 'jest-acceptance', private: true, devDependencies: { jest: SANDBOX_PACKAGES.jest } })}\n`,
    'math.cjs': MATH_SOURCE,
    'authored.txt': 'preserved source\n',
    'coverage/authored.txt': 'preserved report\n',
} as const;
export const MATH_TEST_SOURCE = `const { total, triple } = require("./math.cjs");
test("adds positive values", () => { expect(total([2, -1, 3])).toBe(5); });
`;
export const CORRECTED_MATH_TEST_SOURCE = `${MATH_TEST_SOURCE}test("triples an integer", () => { expect(triple(2)).toBe(6); });\n`;

// tsc
export const COMPILER_SOURCE = 'export const value = missing;\n';
export const JSCONFIG_SANDBOX = { configurations: ['javascript'], level: 'all', files: {} } as const;
export const KNIP_FOLDER_FILES = {
    'package.json': '{"name":"root","private":true,"type":"module","main":"index.js"}',
    'index.js': 'import "./docs/index.js";\n',
    'docs/package.json': '{"name":"docs","private":true,"type":"module","main":"index.js"}',
    'docs/index.js': 'console.log("docs");\n',
} as const;
export const OWN_TYPESCRIPT_RESULTS = [
    {
        check: 'javascript/tsc',
        status: 'failed',
        findings: [
            {
                file: 'source.js',
                line: 1,
                column: 22,
                rule: 'TS2304',
                fixable: false,
            },
        ],
    },
] as const;
