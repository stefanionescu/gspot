import { DOCS_PATHS } from '#cli/config/manifests.ts';
import { GSPOT_FOLDER, GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';

// command checks
export const COMMAND_CHECK_HELP = 'Read the command output; this repository declares the check.';
export const COMMAND_CHECK_WHY = 'This repository runs this command as one of its checks.';

// file layout
export const FIRST_TABLES = [
    'hooks',
    'ci',
    'rule_files',
    'format',
    'limits',
    'naming',
    'structure',
    'dependencies',
    'docs',
    'licenses',
    'spelling',
] as const;
export const LAST_TABLES = ['tools', 'scope', 'import_rule', 'command_check', 'ignore'] as const;
export const ROOT_KEYS = [
    'level',
    'configurations',
    'removed_configurations',
    'test_files',
    'tool_timeout_seconds',
] as const;
export const SETTINGS_PREFACE = /^(?:# Change these settings[^\n]*\n(?:# Run gspot list settings[^\n]*\n)?)?/u;
export const SETTINGS_PREFACE_LINES = [
    '# Change these settings with `gspot set`, `unset`, `ignore`, or `unignore`, and the configurations with `gspot add` or `remove`.',
    '# Run gspot list settings to see each setting. Records such as [[scope]] and [[command_check]] are written by hand.',
] as const;
// taplo formats these files, and gspot writes gspot.toml in the layout that taplo gives them.
export const TOML_FILES = ['**/*.toml'] as const;

// file read
export const NO_SETTINGS_MESSAGE = 'There is no gspot.toml here. Run gspot init to create one.';
export const SETTINGS_ENCODING_MESSAGE = 'gspot.toml must contain valid UTF-8 text.';

// ignore paths
export const ESCAPED_GLOB_CHARACTERS = new RegExp(String.raw`\\(${GLOB_SPECIAL_CHARACTERS.source})`, 'gu');
export const WINDOWS_SELECTOR_SEPARATOR = new RegExp(String.raw`\\(?!${GLOB_SPECIAL_CHARACTERS.source})`, 'gu');

// levels
export const ALL_LEVEL_SUMMARY =
    'With `all`, gspot also enforces stricter rules for naming, file size, and code structure.';
export const LEVEL_SUMMARY =
    'With `basic`, gspot checks for bugs, security issues, formatting problems, and mistakes in documentation and settings.';

// records
export const NO_CHECK_PATHS_MESSAGE = 'An ignore without check needs paths.';
export const NO_ROOT_SCOPE_MESSAGE = 'The scopes hold no repository root.';
export const REASON_PLACEHOLDER = '"<why>"';
export const RECORD_PATHS_MESSAGE = ' Its paths say where it applies.';
export const WEAKENINGS_CHECK = 'gspot/weakenings';
export const WEAKENINGS_IGNORE_MESSAGE = `An ignore of ${WEAKENINGS_CHECK} names one rule, so that the check keeps running.`;

// settings file
export const COMMAND_CHECK_ID = /^(?!(?:commit|push)$)[^\s,]+$/u;
export const DEVICE_NAME = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/iu;
export const GSPOT_FOLDER_PATH = new RegExp(`^\\${GSPOT_FOLDER}(?:/|$)`, 'iu');
export const LEFT_OUT_NOTES = {
    ci: 'CI stays off; run gspot set ci.enabled true',
    paths: 'names paths of that repository',
    code: 'runs code',
    repository: 'describes that repository',
    check: 'ignores a command check',
} as const;
export const NO_CHECK_RULE_MESSAGE = 'An ignore without check cannot name a rule. Add the check that owns the rule.';
export const SCOPE_PATH_MESSAGES = {
    portable: String.raw`Use folder names that work on every system: no empty or dot segment, no \ : < > " | ? * or control character, no name that ends in a dot or a space, and no device name such as nul.`,
    gspot: `gspot writes its own files in ${GSPOT_FOLDER}. Choose a scope folder outside it.`,
} as const;
export const SETTINGS_EXAMPLES = [
    { level: 'all' },
    { configurations: ['typescript', 'nextjs', 'markdown'] },
    { test_files: ['tests/**/*.test.ts'] },
    { scope: [{ path: 'services/api', configurations: ['python', 'fastapi'] }] },
    { configurations: ['typescript', 'python'], limits: { max_function_lines: 60, python: { max_file_lines: 300 } } },
    {
        configurations: ['naming'],
        naming: {
            exception: [
                {
                    paths: ['migrations/**'],
                    cases: ['timestamp-snake'],
                    reason: 'Migration filenames begin with their version.',
                },
            ],
        },
    },
    { structure: { environment_readers: ['src/environment.ts'] } },
    {
        structure: {
            reexports: { value: 'index-only', reason: 'The library uses index files to publish its public API.' },
        },
    },
    { configurations: ['javascript'], tools: { eslint: { rules: { 'no-console': [{ allow: ['warn'] }] } } } },
    { format: { indent_width: 4, print_width: 100 } },
    { dependencies: { min_release_age_days: 7 } },
    { spelling: { allowed_words: { Acme: 'The project uses this product name.' } } },
    { licenses: { allowed: ['MIT', 'Apache-2.0'] } },
    {
        ignore: [
            {
                check: 'javascript/eslint',
                rule: 'no-console',
                paths: ['scripts/**'],
                reason: 'Scripts print their results.',
            },
        ],
    },
    {
        command_check: [
            {
                id: 'project/notes',
                command: ['node', 'scripts/check-notes.mjs', '{files}'],
                paths: ['notes/**'],
                stage: 'commit',
                summary: 'Check project notes',
            },
        ],
    },
    { hooks: { enabled: true } },
    { ci: { enabled: true, provider: 'github' } },
    { rule_files: { enabled: true } },
    { tool_timeout_seconds: 300 },
    { import_rule: [{ name: 'core', paths: ['src/core/**'] }] },
] as const;
export const TABLE_DESCRIPTIONS: Readonly<Record<string, string>> = {
    scope: 'Set the configurations and options for one folder.',
    javascript: 'List scripts and entry points and set limits on imports.',
    python: 'Set the import paths and docstring style for Python tools.',
    trpc: 'Identify the files that contain tRPC routers and server code.',
    zustand: 'Choose which files can declare Zustand stores.',
    format: 'Set formatting options that apply across tools.',
    limits: 'Set size and complexity limits for each language.',
    naming: 'Choose how to name files, folders, and identifiers in each language.',
    cloudflare: 'Identify the file that must match the output of `wrangler types`.',
    commits: 'List the types and scopes allowed in commit messages.',
    coverage: 'Set the minimum coverage your test suites must reach.',
    dependencies: 'Set the rules for accepting new package versions and registries.',
    docker: 'Choose the allowed sources for base images and the severity levels that Trivy reports.',
    docs: 'List the external links that gspot can skip.',
    drizzle: 'Tell gspot how to find your Drizzle clients.',
    json: 'Assign schemas to files that SchemaStore does not recognize.',
    licenses: 'List the allowed licenses and any exceptions for individual packages.',
    nginx: 'Choose the container image that tests your nginx configuration.',
    openapi: 'Specify the OpenAPI document to track and the command that generates it.',
    postgres:
        'Choose the PostgreSQL schemas and migrations to check. Specify how your runner applies migrations and runs SQL tests.',
    secrets: 'List your example environment files and the functions that read environment variables.',
    security: 'Add your own Semgrep rules.',
    site: 'Set the site build command and list exceptions for class names and pages.',
    spelling: 'Select an English dialect and list additional words that the spelling check accepts.',
    sql: 'Select the dialect SQLFluff uses to parse your queries.',
    supabase: 'Specify the paths to your Supabase Edge Functions and generated database types.',
    translations: 'Specify the message folder and the base locale for comparing translations.',
    swift: 'Select the Xcode project to build and the imports to keep during analysis.',
    repository: 'Set limits on the files you track in Git.',
    prose: 'List headings to exclude and set length limits for documentation.',
    xcode: 'Specify the entitlements your Xcode project can request.',
    tools: 'Set options for individual tools.',
    ignore: 'Record each exception with a reason and the checks, rules, or paths it covers.',
    command_check: 'Run a project command as a check and specify how gspot reads its output.',
    structure: 'Set rules for re-exports, duplicate code, and the files that can read environment variables.',
    hooks: 'Choose whether `gspot install` enables Git hooks.',
    ci: 'Configure the continuous integration workflow that gspot generates.',
    rule_files: 'Choose which rule files gspot writes for coding agents.',
};
export const TOOL_TIMEOUT_SECONDS_DEFAULT = 600;
export const UNSAFE_CHARACTERS = /[\\:<>"|?*\p{Cc}]/u;
export const UNSAFE_PATH_END = /[. ]$/u;

// settings page
export const SETTINGS_PAGE_SENTENCE = `${DOCS_PATHS.settings} lists every setting.`;

// settings reference
export const HIDDEN_FACT_KEYS = [
    'configurations',
    'languages',
    'reason_for',
    'reason_values',
    'language_defaults',
    'path_role',
    'leftOut',
    'default_all',
    'reasoned',
    'variantOf',
    'value_names',
] as const;
export const JSON_SCHEMA_DIALECT = 'https://json-schema.org/draft/2020-12/schema';
export const SCHEMA_DESCRIPTION = 'This file defines the gspot settings for one Git project.';
export const SETTING_NAME_PLACEHOLDER = '<name>';
