// base check
export const BASE_CHECK = {
    id: 'sandbox/diagnostic',
    command: ['tool'],
    level: 'basic' as const,
    stage: 'commit' as const,
    runs: 'files' as const,
    summary: '',
    why: '',
    help: '',
    output: { format: 'regex' as const, pattern: '(?<message>.+)' },
};

// batch errors
export const BATCH_CHECK = {
    id: 'project/batches',
    stage: 'commit',
    paths: ['*.txt'],
    output: { format: 'json', fields: { file: 'file', rule: 'rule', message: 'message' } },
};
export const BATCH_FINDINGS = [
    { file: 'one.txt', rule: 'kept', message: 'Kept finding.' },
    { file: 'outside.txt', rule: 'outside', message: 'Outside finding.' },
];
export const BATCH_IGNORE = {
    check: 'project/batches',
    rule: 'kept',
    reason: 'This case verifies ignores on error results.',
};

// check copies
export const PYVENV_HOME = 'home = /usr/bin\n';

// copy dependencies
export const BUILT_MODULE = 'export const built = 1;\n';
export const VALUE_ONE_LINE = 'export const value = 1;';

// fixer check
export const FIXER_CHECK = { id: 'sandbox/fixer', paths: ['source.txt'], stage: 'commit' };

// fixer results
export const FIXER_RESULTS = [
    {
        name: 'finding exit with original bytes',
        toolArguments: ['--write', 'source.txt=original', '--exit', '3'],
        exit_codes: [3],
        status: 'unchanged',
        after: 'original',
        note: undefined,
    },
    {
        name: 'finding exit with corrected bytes',
        toolArguments: ['--write', 'source.txt=corrected', '--exit', '3'],
        exit_codes: [3],
        status: 'changed',
        after: 'corrected',
        note: undefined,
    },
    {
        name: 'undeclared exit with partial bytes',
        toolArguments: ['--write', 'source.txt=partial', '--exit', '4'],
        exit_codes: [3],
        status: 'failed',
        after: 'original',
        note: 'failed (exit 4)',
    },
    {
        name: 'default failure with original bytes',
        toolArguments: ['--exit', '3'],
        exit_codes: undefined,
        status: 'failed',
        after: 'original',
        note: 'failed (exit 3)',
    },
] as const;

// placeholders
export const INHERITED_LIMIT_CASE = { settings: '[limits]\nmax_file_lines = 120\n', expected: '120' } as const;
const MISSPELLED_SETTING_NOTE =
    'A placeholder in scope . cannot be filled. There is no setting called hooks.enable. Did you mean hooks.enabled? The settings that exist under that table are hooks.enabled.';
export const UNKNOWN_SETTING_CASES = [
    { placeholder: '{setting:hooks.enable}', scopes: [], note: MISSPELLED_SETTING_NOTE },
    { placeholder: '{each:--flag:hooks.enable}', scopes: [], note: MISSPELLED_SETTING_NOTE },
    {
        placeholder: '{setting:swift.xcode_destination}',
        scopes: [{ path: 'app', configurations: ['swift', 'bash'] }],
        note: 'A placeholder in scope . names swift.xcode_destination. Scope app has it, because it selects swift. Select swift in scope . too, or write the value into the command.',
    },
    {
        placeholder: '{setting:postgres.migrations_folder}',
        scopes: [{ path: 'app', configurations: ['postgres', 'bash'] }],
        note: 'A placeholder in scope . names postgres.migrations_folder. Scope app has it, because it selects postgres. Select postgres in scope . too, or write the value into the command.',
    },
] as const;
export const WORKSPACE_SCOPE_CASES = [
    { scopePath: '', expected: [] },
    { scopePath: 'package', expected: ['--workspace', 'package'] },
    { scopePath: 'docs', expected: [] },
] as const;

// regex findings
const FAILED_RUN = { code: 1 } as const;
export const FILE_LINE_PATTERN = String.raw`^(?<file>[^:]+):(?<line>\d+): (?<message>.*)$`;
const GROUPED_CHECK = {
    ...BASE_CHECK,
    output: {
        format: 'grouped',
        file_pattern: '^(?<file>.+):$',
        pattern: String.raw`^  (?<line>\d+): (?<message>.+)$`,
    },
} as const;
export const LOCATED_CHECK = {
    ...BASE_CHECK,
    output: { format: 'regex', pattern: '^(?<file>[^:]+): (?<message>.*)$' },
} as const;
export const REGEX_OUTPUT_CASES = [
    {
        title: 'regex output that names no real file on a failed run is a check error',
        check: LOCATED_CHECK,
        result: { ...FAILED_RUN, stdout: '2026-09-19T02: FATAL\n' },
        expected: { note: 'tool failed (exit 1):\n2026-09-19T02: FATAL' },
    },
    {
        title: 'grouped output that names no real file on a failed run is a check error',
        check: GROUPED_CHECK,
        result: { ...FAILED_RUN, stdout: 'missing.ts:\n  1: A defect.' },
        expected: {
            note: `tool failed (exit 1):
missing.ts:
  1: A defect.`,
        },
    },
    {
        title: 'a failed run that prints nothing is a check error',
        check: LOCATED_CHECK,
        result: FAILED_RUN,
        expected: { note: 'tool failed (exit 1) and printed nothing.' },
    },
    {
        title: 'regex output with one real file on a failed run keeps every finding',
        check: LOCATED_CHECK,
        result: { ...FAILED_RUN, stdout: '2026-09-19T02: FATAL\nsource.txt: located defect\n' },
        expected: {
            findings: [
                { check: LOCATED_CHECK.id, file: '2026-09-19T02', message: 'FATAL', fixable: false },
                { check: LOCATED_CHECK.id, file: 'source.txt', message: 'located defect', fixable: false },
            ],
        },
    },
];

// revision copies
export const GIT_HOOK_REPORT = {
    reports: [
        {
            kind: 'index',
            source: 'selected\n',
            tree: true,
            ownMetadata: true,
            toolMetadata: true,
            paths: ['source.txt'],
            configuration: 'inherited',
            explicit: 'caller',
            cancelled: true,
        },
        {
            kind: 'commit',
            source: 'committed\n',
            tree: true,
            ownMetadata: true,
            toolMetadata: true,
            paths: ['source.txt'],
            configuration: 'inherited',
            explicit: 'caller',
            cancelled: true,
        },
    ],
    headKept: true,
    indexKept: true,
    workingBytes: 'working\n',
} as const;
export const LFS_POINTER = 'pointer\n';
export const LINE_FEED_NOTES = 'one\ntwo\n';
export const LOWERCASE_SELECT_SQL = 'select 1;\n';
export const SELECTED_SOURCE = 'selected source';
export const STAGED_BLOB = 'new staged blob\n';

// scope runs
export const CHILD_SCOPE_SETTINGS = {
    rules: true,
    scopes: [
        { path: 'api', configurations: [] },
        { path: 'web', configurations: [] },
    ],
} as const;
const CLEANUP_SCRIPT = '#!/usr/bin/env bash\nrm -rf "$target"\n';
export const SCOPE_IGNORE_CASE = {
    ignore: [
        {
            check: 'bash/safety',
            rule: 'recursive-remove',
            paths: ['root.sh'],
            reason: 'The root script owns process cleanup.',
        },
        {
            check: 'bash/safety',
            rule: 'recursive-remove',
            paths: ['app/cleanup.sh'],
            reason: 'The application script owns process cleanup.',
        },
    ],
    files: {
        'root.sh': CLEANUP_SCRIPT,
        'app/cleanup.sh': CLEANUP_SCRIPT,
        'app/child/cleanup.sh': CLEANUP_SCRIPT,
        'sibling/cleanup.sh': CLEANUP_SCRIPT,
    },
    checks: [
        { check: 'bash/safety', scope: '', status: 'passed', findings: [] },
        { check: 'bash/safety', scope: 'app', status: 'passed', findings: [] },
        {
            check: 'bash/safety',
            scope: 'app/child',
            status: 'failed',
            findings: [{ file: 'app/child/cleanup.sh', rule: 'recursive-remove' }],
        },
        {
            check: 'bash/safety',
            scope: 'sibling',
            status: 'failed',
            findings: [{ file: 'sibling/cleanup.sh', rule: 'recursive-remove' }],
        },
    ],
} as const;

// tool findings
export const BANNER_FINDING = { check: BASE_CHECK.id, file: '', message: 'Banner', fixable: false };
export const JSON_FILE_OUTPUT = { format: 'json' as const, fields: { file: 'file', message: 'message' } };
export const LOCATED_FINDING = { ...BANNER_FINDING, file: 'source.ts', message: 'A defect.' };

// tool patterns
export const TOOL_PATTERN_CASES = [
    {
        name: 'Syncpack version mismatch',
        check: 'dependencies/syncpack',
        code: 1,
        output: `Versions differ
  ✘ lodash 1.0.0 in packages/app/package.json at dependencies.lodash (HighestSemverMismatch)
2 issues found`,
        expected: [
            {
                file: 'packages/app/package.json',
                rule: 'HighestSemverMismatch',
                message: 'lodash 1.0.0 in packages/app/package.json at dependencies.lodash',
                fixable: false,
            },
        ],
    },
    {
        name: 'Prettier warnings and errors',
        check: 'format/prettier',
        code: 2,
        output: `[warn] source.ts
[warn] Code style issues found in the above file. Run Prettier with --write to fix.
[error] broken.ts: SyntaxError: Expression expected. (2:7)`,
        expected: [
            { file: 'source.ts', fixable: true },
            { file: 'broken.ts', line: 2, column: 7, message: 'Expression expected.', fixable: false },
        ],
    },
    {
        name: 'Deptry dependencies',
        check: 'python/deptry',
        code: 1,
        output: "pyproject.toml: DEP002 'unused' defined as a dependency but not used in the codebase\nsource.py:3:1: DEP001 'missing' imported but missing from the dependency definitions",
        expected: [
            {
                file: 'pyproject.toml',
                rule: 'DEP002',
                message: "'unused' defined as a dependency but not used in the codebase",
                fixable: false,
            },
            {
                file: 'source.py',
                line: 3,
                column: 1,
                rule: 'DEP001',
                message: "'missing' imported but missing from the dependency definitions",
                fixable: false,
            },
        ],
    },
    {
        name: 'pytest coverage below the limit',
        check: 'pytest/tests',
        code: 1,
        output: 'FAIL Required test coverage of 80% not reached. Total coverage: 50%',
        expected: [
            {
                file: '',
                message: 'FAIL Required test coverage of 80% not reached. Total coverage: 50%',
                fixable: false,
            },
        ],
    },
    {
        name: 'pytest collected no tests',
        check: 'pytest/tests',
        code: 5,
        output: 'no tests ran in 0.01s',
        expected: [{ file: '', message: 'no tests ran in 0.01s', fixable: false }],
    },
    {
        name: 'Jest console output',
        check: 'jest/tests',
        code: 0,
        output: `  ● Console

    console.log
      hello
`,
        expected: [],
    },
] as const;
