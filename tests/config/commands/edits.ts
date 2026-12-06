// edit refusals
export const ABSENT_RULE_FILE_SAMPLE = {
    files: {
        'gspot.toml': `configurations = ["security"]
[security]
semgrep_rules = []
[rule_files]
enabled = false
`,
    },
    message:
        'gspot.toml:3: security.semgrep_rules.0: missing.yml names no file. Point semgrep_rules at a file, relative to its table.',
} as const;
const COMMAND_VALUE_SETTINGS = `configurations = ["site"]
[rule_files]
enabled = false
[site]
allowed_unlisted_pages = { value = ["private/index.html"], reason = "The private page belongs outside the public site map." }
`;
export const REFUSAL_FILES = { 'gspot.toml': COMMAND_VALUE_SETTINGS, 'control.txt': 'preserve\n' } as const;

// removed settings and ignores
export const DELETION_CASES = [
    {
        name: 'remove deletes settings that only the removed configuration exposes and names the deleted keys',
        tables: `[sql]
dialect = "sqlite"
[limits]
max_file_lines = 250
`,
        output: 'sql.dialect',
        key: 'limits',
        kept: { max_file_lines: 250 },
    },
    {
        name: 'remove deletes the ignores of the checks that no scope selects after it, and names their checks',
        tables: `[[ignore]]
check = "sql/sqlfluff"
rule = "LT01"
reason = "The dump keeps its spacing."

[[ignore]]
check = "bash/shellcheck"
reason = "The scripts are generated."
`,
        output: 'Removed 1 ignore of sql/sqlfluff.',
        key: 'ignore',
        kept: [{ check: 'bash/shellcheck', reason: 'The scripts are generated.' }],
    },
] as const;
export const DUMP_IGNORE_TABLES = `[[ignore]]
check = "sql/sqlfluff"
reason = "The dump keeps its spacing."
`;
export const SCOPE_IGNORE_CASES = [
    {
        name: 'keeps the ignores of a configuration that the root still selects',
        configurations: ['sql'],
        scopes: [{ path: 'db' }],
        summary: 'Removed sql from scope db.',
        ignores: [{ check: 'sql/sqlfluff', reason: 'The dump keeps its spacing.' }],
    },
    {
        name: 'deletes the ignores of a configuration that only a scope with no folder still selects',
        configurations: [],
        scopes: [
            { path: 'db', configurations: ['sql'] },
            { path: 'old', configurations: ['sql'] },
        ],
        summary: 'Removed sql from scope db. Removed 1 ignore of sql/sqlfluff.',
        ignores: undefined,
    },
] as const;

// scope inheritance
export const INHERITED_CONFIGURATION_SETTINGS = `configurations = ["markdown", "bash"]
[rule_files]
enabled = false
[[scope]]
path = "api"
`;

// scope removals
export const API_LANGUAGE_REASON = 'The API uses another language.';
export const EXCLUDED_CONFIGURATION_SETTINGS = `configurations = ["typescript"]
[rule_files]
enabled = false
[[scope]]
path = "api"
removed_configurations = { typescript = "The API scope uses Bash without the inherited TypeScript tools." }
`;
const PARENT_CONFIGURATION_SETTINGS = `configurations = ["markdown"]
[rule_files]
enabled = false
[[scope]]
path = "api"
configurations = ["bash"]
[[scope]]
path = "api/child"
configurations = ["python"]
`;
export const SCOPE_REMOVALS = [
    {
        name: 'a scope that inherits bash records the removal in the scope',
        settings: INHERITED_CONFIGURATION_SETTINGS,
        files: { 'api/entry.sh': 'echo api\n' },
        scope: 'api',
        expected: {
            configurations: ['markdown', 'bash'],
            scopes: { api: { configurations: [] } },
        },
    },
    {
        name: 'a child drops a parent configuration and keeps its own configuration and ancestors',
        settings: PARENT_CONFIGURATION_SETTINGS,
        files: { 'api/entry.sh': 'echo api\n', 'api/child/entry.py': 'value = 1\n' },
        scope: 'api/child',
        expected: {
            configurations: ['markdown'],
            scopes: {
                api: { configurations: ['bash'] },
                'api/child': { configurations: ['python'] },
            },
        },
    },
] as const;

// set values
export const ROOT_EDITORCONFIG = 'root = true\n';
export const STRING_SETTING_VALUES = [
    { key: 'naming.banned_words', words: ['2024'], value: ['2024'] },
    { key: 'dependencies.bun_scanner', words: ['true'], value: 'true' },
] as const;
