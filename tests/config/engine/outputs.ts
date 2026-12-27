import { TYPO } from '#tests/config/setup/configurations.ts';

// crash output
export const ASTRO_CHECK_SUMMARY = [
    '\u{1B}[1mResult (1 file): \u{1B}[22m',
    '- \u{1B}[1m\u{1B}[31m1 error\u{1B}[39m\u{1B}[22m',
].join('\n');
export const TYPE_ERROR_MESSAGE = "Type 'string' is not assignable to type 'number'.";
export const ASTRO_CHECK_OUTPUT = [
    `\u{1B}[96msrc/env.ts\u{1B}[0m:\u{1B}[93m1\u{1B}[0m:\u{1B}[93m14\u{1B}[0m - \u{1B}[91merror\u{1B}[0m\u{1B}[90m ts(2322): \u{1B}[0m${TYPE_ERROR_MESSAGE}`,
    '',
    "\u{1B}[7m1\u{1B}[0m export const count: number = 'three';",
    '\u{1B}[7m \u{1B}[0m \u{1B}[91m             ~~~~~\u{1B}[0m',
    '',
    ASTRO_CHECK_SUMMARY,
].join('\n');
export const CRASH_TAIL_CASES = [
    {
        name: 'frames after the cause',
        stdout: '',
        stderr: `Error: Cannot find package example
    at load (loader.js:1:2)
    at start (main.js:2:3)`,
        expected: 'Error: Cannot find package example',
        verbose: `Error: Cannot find package example
    at load (loader.js:1:2)
    at start (main.js:2:3)`,
    },
    {
        name: 'frames at the start of both streams',
        stdout: '    at output (stdout.js:1:2)\nError: stdout cause',
        stderr: '    at error (stderr.js:2:3)\nError: stderr cause',
        expected: 'Error: stderr cause\nError: stdout cause',
        verbose: `at error (stderr.js:2:3)
Error: stderr cause
at output (stdout.js:1:2)
Error: stdout cause`,
    },
] as const;
export const ESLINT_CRASH = { code: 1, stderr: 'Oops! Something went wrong\n' } as const;
export const ESLINT_TOOL = {
    name: 'eslint',
    installers: {},
    kind: 'program' as const,
    crash_pattern: '^Oops! Something went wrong',
} as const;

// json output
export const FIX_FIELD_CASES = [
    ['absent', {}, false],
    ['object', { fix: { range: [0, 1], text: '' } }, true],
    ['null', { fix: null }, false],
    ['empty list', { fix: [] }, false],
    ['list of one edit', { fix: [{ edit: 'replace' }] }, true],
] as const;
export const FLAT_JSON_FINDINGS = [
    {
        check: 'nginx/gixy',
        file: 'nginx.conf',
        line: 9,
        rule: 'ssrf',
        message: 'Possible SSRF.',
        fixable: false,
    },
] as const;
export const INVALID_FINDING_REPORTS = [
    {
        name: 'a null finding',
        output: { format: 'json' },
        stdout: '[null]',
    },
    {
        name: 'a finding without its mapped message',
        output: { format: 'json', fields: { message: 'message' } },
        stdout: '[{}]',
    },
    {
        name: 'a nested value that is not a list',
        output: { format: 'json', children: ['messages'] },
        stdout: '[{"messages":{}}]',
    },
] as const;
export const NESTED_LIST_FORMAT = {
    format: 'json' as const,
    list: 'files',
    children: ['violations'],
    fields: { file: 'filepath', line: 'start_line_no', rule: 'code', message: 'description' },
} as const;
export const NESTED_LIST_OUTPUT = {
    results: [
        {
            source: { path: 'bun.lock' },
            packages: [
                {
                    package: { name: 'qs', version: '6.15.3' },
                    vulnerabilities: [{ id: 'GHSA-1', summary: 'Denial of service.' }],
                },
            ],
        },
    ],
} as const;
export const TWO_LEVEL_FORMAT = {
    format: 'json' as const,
    list: 'results',
    children: ['packages', 'vulnerabilities'],
    fields: { file: 'source.path', rule: 'id', message: ['package.name', 'package.version', 'summary'] },
} as const;

// osv-scanner output
export const PYJWT_LOCKFILE = `version = 1

[[package]]
name = "pyjwt"
version = "2.10.1"
`;

// output formats
export const CHECK_OUTPUTS = [
    { format: 'knip', inputs: ['shape', 'foreign'] },
    { format: 'semgrep', inputs: ['shape', 'foreign'] },
    { format: 'typos', inputs: ['foreign'] },
    { format: 'vale', inputs: ['shape', 'foreign'] },
    { format: 'osv-scanner', inputs: ['shape', 'foreign'] },
] as const;
export const EDITORCONFIG_REPORT = `source.js:
	Wrong line endings or no final newline
 notes.txt:
	1: Trailing whitespace

2 errors found
`;
export const LINE_ENDING_CASES = [
    ['LF', '\n'],
    ['CRLF', '\r\n'],
] as const;
export const WINDOWS_ROOT_CASES = [
    {
        root: 'C:/work',
        stdout: `error: invalid TOML
  ┌─ C:/work/settings.toml:2:3
  │
`,
        stderr: '',
        line: 2,
        column: 3,
    },
    { root: '/repository', stdout: '', stderr: '  ┌─ settings.toml:2:1\n', line: 2, column: 1 },
] as const;

// semgrep output
export const SEMGREP_MATCH = {
    check_id: 'gspot.bash.eval',
    path: 'scripts/café build.sh',
    start: { line: 2, col: 1 },
    extra: { message: 'eval runs a string as code.' },
} as const;
export const SEMGREP_PARSE_ERROR = {
    code: 3,
    type: ['PartialParsing', []],
    message: 'Syntax error in source.',
    path: 'scripts/café build.sh',
    spans: [{ file: 'scripts/café build.sh', start: { line: 1, col: 1 } }],
} as const;
export const SEMGREP_REFUSED_REPORTS = [
    ['a scanner error', JSON.stringify({ results: [], errors: [{ ...SEMGREP_PARSE_ERROR, code: 2 }] })],
    ['a rule error', JSON.stringify({ results: [], errors: [{ ...SEMGREP_PARSE_ERROR, type: 'RuleParseError' }] })],
    ['an error without a position', JSON.stringify({ results: [], errors: [{ ...SEMGREP_PARSE_ERROR, spans: [] }] })],
] as const;

// typos output
export const TYPO_REPORT = {
    type: 'typo',
    path: 'sample.txt',
    line_num: 1,
    byte_offset: 0,
    typo: TYPO.the,
    corrections: ['the'],
} as const;
export const TYPOS_FINDING_CASES = [
    {
        name: 'a byte offset after Unicode text',
        source: `café ${TYPO.the}\n`,
        report: { ...TYPO_REPORT, byte_offset: 6 },
        expected: {
            file: 'sample.txt',
            line: 1,
            column: 6,
            message: `\`${TYPO.the}\` is a typo for \`the\``,
            fixable: false,
        },
    },
    {
        name: 'several possible corrections',
        source: `${TYPO.the}\n`,
        report: { ...TYPO_REPORT, corrections: ['the', 'tea'] },
        expected: {
            file: 'sample.txt',
            line: 1,
            column: 1,
            message: `\`${TYPO.the}\` is a typo for \`the\`, \`tea\``,
            fixable: false,
        },
    },
    {
        name: 'a word with no correction',
        source: `${TYPO.the}\n`,
        report: { ...TYPO_REPORT, corrections: [] },
        expected: {
            file: 'sample.txt',
            line: 1,
            column: 1,
            message: `\`${TYPO.the}\` is not allowed`,
            fixable: false,
        },
    },
    {
        name: 'a misspelled file name',
        source: '',
        report: { type: 'typo', path: `${TYPO.the}.txt`, byte_offset: 0, typo: TYPO.the, corrections: ['the'] },
        expected: {
            file: `${TYPO.the}.txt`,
            message: `Filename: \`${TYPO.the}\` is a typo for \`the\``,
            fixable: false,
        },
    },
] as const;
