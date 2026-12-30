import cliPackage from '#cli-package' with { type: 'json' };
import { FINDINGS_SHOWN } from '#cli/config/commands/check.ts';
import { PROJECT_ENVIRONMENT_MESSAGE } from '#cli/config/tools/programs.ts';
import { PUSH_INPUT_MESSAGE, INVALID_PUSH_INPUT_MESSAGE } from '#cli/config/repository/revisions.ts';

// check cancellation
export const AUTHORED_SCRIPT = 'echo authored\n';
export const CANCELLATION_REPORT_CASES = [
    { signal: 'SIGINT', format: 'json' },
    { signal: 'SIGTERM', format: 'text' },
] as const;
export const SIGNAL_EXITS = [
    { operation: 'init', signal: 'SIGINT', exitCode: 130 },
    { operation: 'checkout-index', signal: 'SIGTERM', exitCode: 143 },
] as const;

// check fixes
export const FIXED_TEXT = 'fixed\n';
export const FIXER_FAILURE = `the formatter loaded a fallback
TypeError [ERR_BAD_CONFIG]: Invalid option.
at readConfig`;
export const UNREPORTED_TEXT = 'input\n';

// check refusals
const INVALID_UTF8_BYTE = 0xff;
const LINE_FEED_BYTE = 0x0a;
const UTF16_MARKER_BYTE = 0xfe;
export const PUSH_INPUT_REFUSALS = [
    {
        name: 'text that is no ref update',
        stdin: 'not a ref update\n',
        message: INVALID_PUSH_INPUT_MESSAGE,
    },
    {
        name: 'bytes that are not UTF-8',
        stdin: [INVALID_UTF8_BYTE, UTF16_MARKER_BYTE, LINE_FEED_BYTE],
        message: PUSH_INPUT_MESSAGE,
    },
] as const;

// check report
export const ENVIRONMENT_CHECK = {
    check: 'python/basedpyright',
    scope: '',
    status: 'missing' as const,
    missing: 'environment' as const,
    fileCount: 1,
    duration: 0,
    findings: [],
    note: PROJECT_ENVIRONMENT_MESSAGE,
};
const TEST_VERSION = '0.0.0-test';
export const FAILED_CHECK_REPORT = {
    comparison: null,
    fixes: null,
    version: TEST_VERSION,
    notes: Array.of<string>(),
    stages: ['commit', 'push'] as const,
    started: '2026-09-18T00:00:00.000Z',
    duration: 10,
    checks: [
        {
            check: 'bash/shellcheck',
            scope: '',
            status: 'failed' as const,
            fileCount: 3,
            duration: 120,
            rerun: 'gspot check --only bash/shellcheck',
            findings: [
                {
                    check: 'bash/shellcheck',
                    file: 'a.sh',
                    line: 4,
                    column: 3,
                    rule: 'SC2086',
                    message: 'Double quote to prevent globbing.',
                    help: 'Quote it.',
                    explain: 'gspot explain bash/shellcheck SC2086',
                    fixable: false,
                },
            ],
        },
        { check: 'bash/shfmt', scope: '', status: 'passed' as const, fileCount: 3, duration: 20, findings: [] },
        {
            check: 'format/prettier',
            scope: 'api',
            status: 'missing' as const,
            fileCount: 1,
            duration: 0,
            findings: [],
            note: 'prettier is not installed. Run: mise install',
        },
    ],
    ignores: [{ check: 'bash/shellcheck', rule: 'SC2312', reason: 'why' }],
    skippedCount: {},
    unstagedChanges: 0,
    partial: false,
    failed: ['bash/shellcheck', 'format/prettier'],
    exitCode: 1,
} as const;
export const FINDING_COUNT = FINDINGS_SHOWN + 1;
export const FINDINGS_TOOL_ARGUMENTS = [
    ...Array.from({ length: FINDING_COUNT }, (_, index) => ['--line', `finding ${String(index + 1)}.`]).flat(),
    '--exit',
    '1',
];
export const NPM_GSPOT_PACKAGE = JSON.stringify({
    packageManager: 'npm@11.10.1',
    devDependencies: { [cliPackage.name]: cliPackage.version },
});

// check selection
export const FEATURE_IMPORT_RULE = `
[[import_rule]]
name = "features"
paths = ["src/features/**"]
`;
export const NAMING_SCOPE_SETTINGS = {
    level: 'all',
    rules: true,
    scopes: [
        { path: 'api', configurations: ['javascript', 'naming'] },
        { path: 'web', configurations: ['javascript', 'naming'] },
    ],
} as const;
export const PROJECT_FINDINGS = {
    output: `src/selected.ts:demo:here
src/other.ts:demo:elsewhere
:demo:fileless
node_modules/pkg/index.d.ts:demo:installed
`,
    findings: [
        { file: 'src/selected.ts', rule: 'demo', message: 'here' },
        { file: 'src/other.ts', rule: 'demo', message: 'elsewhere' },
        { rule: 'demo', message: 'fileless' },
        { file: 'node_modules/pkg/index.d.ts', rule: 'demo', message: 'installed' },
    ],
};

// push checks
export const PUSH_CHECK_COMMAND = [
    'check',
    '--hook',
    'pre-push',
    '--only',
    'project/bash-syntax',
    '--json',
    '--',
    'origin',
    'unused',
] as const;

// staged findings
const ARGUMENT_READING_LIBRARY = {
    'scripts/lib.sh': String.raw`#!/usr/bin/env bash
say() {
    printf "%s\n" "$1"
}
`,
};
export const DOCUMENTED_FILES = {
    'docs/guide.md': 'Read `POLICY.md`, `options.json` and `TERMS.md`.\r\nRead `./POLICY.md`.\r\n',
    'POLICY.md': '# Policy\n',
    'docs/options.json': '{}\n',
    'legal/TERMS.md': '# Terms\n',
    'notes.md': `See \`unrelated.md\`.

\`\`\`sh
cat TERMS.md
\`\`\`
`,
};
export const DOCUMENTED_TASK = {
    'README.md': `# Example

Run \`mise run lint\`.
`,
    'mise.toml': '[tasks.test]\nrun = "true"\n',
    '.mise/tasks/lint': '#!/usr/bin/env bash\n',
};
const STAGED_CALL = {
    path: 'scripts/run.sh',
    text: 'say two\n',
    check: 'bash/unread-arguments',
    finding: { file: 'scripts/lib.sh', line: 2, rule: 'unread-arguments' },
};
export const STAGED_EDIT_FILES = {
    'README.md': `# Example

Read \`src/missing.ts\`.
`,
    'notes.txt': 'first\n',
    'scripts/lib.sh': String.raw`#!/usr/bin/env bash
say() {
    printf "hello\n"
}
`,
    'scripts/run.sh': `#!/usr/bin/env bash
# shellcheck source=scripts/lib.sh
source scripts/lib.sh
say one
`,
};
export const STAGED_FINDINGS = [
    {
        change: 'a staged edit to a guide',
        path: 'README.md',
        text: '\nMore.\n',
        unstaged: {},
        check: 'docs/missing-paths',
        finding: { file: 'README.md', line: 3, rule: 'missing-path' },
    },
    { change: 'a staged call to an unchanged function', ...STAGED_CALL, unstaged: {} },
    { change: 'a staged call with an unstaged fix', ...STAGED_CALL, unstaged: ARGUMENT_READING_LIBRARY },
] as const;

// staged snapshot
export const NOTES_MARKDOWN = '# Notes\n';
export const SPACED_SCRIPT_PATH = 'script with spaces.sh';
export const UPPERCASE_NOTES_MARKDOWN = '# NOTES\n';
