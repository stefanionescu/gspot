import type { RunReport } from '#cli/types/engine.ts';

// init report
export const HOOK_NAMED_SOURCE = 'export function useThing() { return true; }\n';
export const HOOKS_PATH_CASES = [
    { hooksPath: '', named: ['none'], unnamed: ['use-thing.ts'] },
    { hooksPath: 'hooks', named: ['hooks/', 'pre-commit', 'use-thing.ts', '(your own)'], unnamed: [] },
    { hooksPath: '.husky', named: ['.husky/', 'pre-commit', '(husky)'], unnamed: ['use-thing.ts'] },
] as const;
export const NON_UTF8_INIT_FILES = [
    { path: 'pyrightconfig.json', configurations: 'python', files: {} },
    { path: '.editorconfig', configurations: 'format', files: {} },
    { path: '.prettierrc', configurations: 'format', files: {} },
    { path: '.markdownlint.json', configurations: 'markdown', files: {} },
    { path: 'deploy.sh', configurations: 'format,bash', files: {} },
    { path: 'App.xcodeproj/project.pbxproj', configurations: 'swift,xcode', files: {} },
    {
        path: 'src/a.ts',
        configurations: 'javascript,typescript',
        files: { 'tsconfig.json': '{"compilerOptions":{"allowImportingTsExtensions":true}}\n' },
    },
] as const;

// init selection
export const CONFIGURATION_CHOICES = [
    { configurations: undefined, selected: ['javascript'] },
    { configurations: ['javascript', 'python'], selected: ['javascript', 'python'] },
] as const;
export const NODE_SCRIPT = '#!/usr/bin/env node\nconsole.log(1);\n';
export const TOOL_ONLY_PACKAGE = '{"private":true,"devDependencies":{"prettier":"3.8.1"}}\n';

// init template
export const COMMENTED_TEMPLATE = `# Old team preface
configurations = ['typescript']

# Keep modules short.
[limits]
max_file_lines = 100
`;
export const CRLF_TEMPLATE = COMMENTED_TEMPLATE.replaceAll('\n', '\r\n');
export const MARKDOWN_PROJECT_TEMPLATE = `configurations = ["markdown"]

[limits]
max_file_lines = 250

[licenses]
allowed = ["MIT"]

[tools.ruff]
rules = ["ANN"]
`;
export const TEAM_LEFT_OUT = [
    { key: 'ci.enabled', note: 'CI stays off; run gspot set ci.enabled true' },
    { key: 'ci.provider', note: 'CI stays off; run gspot set ci.enabled true' },
    { key: 'nginx.image', note: 'runs code' },
    { key: '[[import_rule]] app', note: 'names paths of that repository' },
    { key: '[[ignore]] licenses', note: 'ignores a command check' },
    { key: 'test_files', note: 'names paths of that repository' },
    { key: 'javascript.import_extension', note: 'describes that repository' },
    { key: '[[scope]] apps/web', note: 'names paths of that repository' },
    { key: '[[command_check]] licenses', note: 'runs code' },
    { key: '[[ignore]] javascript/eslint no-console', note: 'names paths of that repository' },
];
export const TEAM_TEMPLATE = `# gspot settings for this repository. Change them with gspot set, unset, add, remove, ignore, and unignore.

configurations = ["typescript"]
level = "all"
test_files = ["**/*.spec.ts"]

# The parsers are state machines.
[limits]
max_function_lines = { value = 80, reason = "The parsers are state machines." }

[javascript]
import_extension = "js"

[tools.eslint.rules]
eqeqeq = ["smart"]

[[scope]]
path = "apps/web"
configurations = ["react"]

[[command_check]]
id = "licenses"
command = ["./scripts/licenses.sh"]
paths = ["**/*"]
stage = "manual"

[[ignore]]
check = "commits/commitlint"
rule = "subject-case"
reason = "Our commit subjects start with a ticket number."

[[ignore]]
check = "javascript/eslint"
rule = "no-console"
paths = ["scripts/**"]
reason = "The scripts print their output."

[ci]
enabled = true
provider = "github"

[nginx]
image = "nginx:stable"

[[import_rule]]
name = "app"
paths = ["app/**"]

[[ignore]]
check = "licenses"
reason = "The command runs separately."
`;
export const TEMPLATE_SCOPE_FILES = {
    'package.json': '{"private":true,"workspaces":["apps/*"],"devDependencies":{"left-pad":"1.0.0"}}',
    'apps/web/package.json': '{"private":true,"dependencies":{"react":"1.0.0"}}',
    'apps/web/app.tsx': 'export const App = () => <main>Hello</main>;\n',
};
export const UNSELECTED_IGNORE_TEMPLATE = {
    template: `configurations = ["markdown"]

[[ignore]]
check = "sql/sqlfluff"
reason = "The dumps keep their spacing."

[[ignore]]
check = "markdown/markdownlint"
reason = "The notes keep their upstream style."
`,
    ignores: [{ check: 'markdown/markdownlint', reason: 'The notes keep their upstream style.' }],
    leftOut: [{ key: '[[ignore]] sql/sqlfluff', note: 'no selected configuration reads it' }],
} as const;

// init write
export const AUTHORED_TYPOS_CONFIG = '[default.extend-words]\nAuthored = "Authored"\n';
export const GENERATED_WRITE_MESSAGE = 'Generated write denied';

// scan report
export const SCAN_RUN_REPORT: RunReport = {
    comparison: null,
    fixes: null,
    notes: [],
    version: '0.0.0-test',
    stages: ['commit', 'push'],
    started: '2026-01-01T00:00:00.000Z',
    duration: 4200,
    checks: [
        {
            check: 'javascript/eslint',
            scope: '',
            status: 'failed',
            fileCount: 2,
            duration: 2000,
            findings: [1, 2, 3, 4].map((line) => ({
                check: 'javascript/eslint',
                file: 'src/a.ts',
                line,
                rule: 'no-console',
                message: 'Unexpected console statement.',
                fixable: false,
            })),
        },
        {
            check: 'secrets/gitleaks-staged',
            scope: '',
            status: 'failed',
            fileCount: 2,
            duration: 1000,
            findings: [
                {
                    check: 'secrets/gitleaks-staged',
                    file: 'src/key.ts',
                    line: 2,
                    rule: 'generic-api-key',
                    message: 'Detected a key.',
                    fixable: false,
                },
            ],
        },
        {
            check: 'format/prettier',
            scope: '',
            status: 'failed',
            fileCount: 2,
            duration: 500,
            findings: ['src/a.ts', 'src/b.ts'].map((file) => ({
                check: 'format/prettier',
                file,
                message: 'Not formatted the way Prettier formats it.',
                fixable: true,
            })),
        },
        {
            check: 'spelling/typos',
            scope: '',
            status: 'failed',
            fileCount: 1,
            duration: 500,
            findings: [
                {
                    check: 'spelling/typos',
                    file: 'README.md',
                    line: 1,
                    message: 'A word is misspelled.',
                    fixable: true,
                },
            ],
        },
        {
            check: 'secrets/environment-examples',
            scope: '',
            status: 'passed',
            fileCount: 2,
            duration: 900,
            findings: [],
        },
        {
            check: 'python/ruff',
            scope: '',
            status: 'missing',
            fileCount: 1,
            duration: 0,
            findings: [],
            note: 'ruff is not installed.',
        },
    ],
    ignores: [],
    skippedCount: {},
    unstagedChanges: 0,
    partial: false,
    failed: ['javascript/eslint', 'secrets/gitleaks-staged', 'format/prettier', 'spelling/typos'],
    exitCode: 1,
};
