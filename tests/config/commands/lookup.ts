// explain lint rules
export const ASTRO_RULE_PLUGIN =
    'export default { rules: { "no-set-html-directive": { meta: { docs: { description: "Disallow set:html." } } } } };\n';
export const RUFF_SUMMARIES = [
    {
        summary: 'Add `from __future__ import annotations` to simplify `{name}`',
        description: 'Add `from __future__ import annotations` to simplify `<name>`',
    },
    { summary: 'Unused {}', description: 'Unused <value>' },
    { summary: 'Expected {count:?} blank lines', description: 'Expected <count> blank lines' },
] as const;
export const RULE_OPTIONS = [
    ['gspot/no-trivial-files', 'gspot set structure.reexports <value> or gspot set limits.max_index_exports <value>'],
    ['max-params', 'gspot set limits.max_function_parameters <value>'],
    ['no-param-reassign', `gspot set tools.eslint.rules '{ "no-param-reassign" = [<options>] }'`],
] as const;
export const RULE_PACKAGES = {
    eslint: 'eslint/use-at-your-own-risk',
    'eslint-plugin-n': 'eslint-plugin-n',
    'typescript-eslint': 'typescript-eslint',
    stylelint: 'stylelint',
    '@gspothq/eslint-plugin': '@gspothq/eslint-plugin',
} as const;
export const RULE_PAGES = [
    { check: 'javascript/eslint', rule: 'no-var', tool: 'eslint', key: 'no-var' },
    {
        check: 'javascript/eslint',
        rule: 'gspot/no-trivial-functions',
        tool: '@gspothq/eslint-plugin',
        key: 'no-trivial-functions',
    },
    {
        check: 'javascript/eslint',
        rule: '@typescript-eslint/no-explicit-any',
        tool: 'typescript-eslint',
        key: 'no-explicit-any',
    },
    {
        check: 'javascript/eslint',
        rule: 'n/prefer-global/process',
        tool: 'eslint-plugin-n',
        key: 'prefer-global/process',
    },
    { check: 'css/stylelint', rule: 'color-no-invalid-hex', tool: 'stylelint', key: 'color-no-invalid-hex' },
] as const;
export const UNKNOWN_RULES = [
    ['javascript/eslint', 'no-consolee'],
    ['javascript/eslint', 'n/no-such-rule'],
    ['css/stylelint', 'no-such-rule'],
] as const;

// explain settings
export const REASON_VALUES = [
    {
        key: 'limits.max_file_lines',
        root: '200',
        child: '400',
        value: [200, 400],
        needsReason: true,
    },
    {
        key: 'limits.trivial_function_statements',
        root: '3',
        child: '1',
        value: [3, 1],
        needsReason: true,
    },
    {
        key: 'dependencies.allowed_registries',
        root: '["registry.npmjs.org", "registry.yarnpkg.com"]',
        child: '["registry.example.com"]',
        value: [
            ['registry.npmjs.org', 'registry.yarnpkg.com'],
            ['registry.npmjs.org', 'registry.yarnpkg.com', 'registry.example.com'],
        ],
        needsReason: true,
    },
    {
        key: 'naming.banned_words',
        root: '["temporary"]',
        child: '["other"]',
        value: [['temporary'], ['temporary', 'other']],
        needsReason: false,
    },
] as const;

// explain subjects
export const PATH_IGNORE = {
    check: 'bash/shellcheck',
    rule: 'SC2086',
    reason: 'The script deliberately splits a list of arguments.',
} as const;
export const EXPLAIN_SETTINGS = `configurations = []

[[scope]]
path = "api"
configurations = ["bash"]

[[ignore]]
check = "${PATH_IGNORE.check}"
rule = "${PATH_IGNORE.rule}"
paths = ["api/build.sh"]
reason = "${PATH_IGNORE.reason}"
`;
export const IGNORED_FILE_REMEDY = {
    tables: `[[ignore]]
paths = ["drafts"]
reason = "The drafts folder holds notes that no check reads."

[[ignore]]
check = "secrets/gitleaks-staged"
paths = ["drafts"]
reason = "The drafts folder holds notes that no check reads."

[[ignore]]
check = "secrets/gitleaks-pushed"
paths = ["drafts"]
reason = "The drafts folder holds notes that no check reads."

[[ignore]]
check = "python/ruff"
paths = ["drafts"]
reason = "The drafts folder holds notes that no check reads."
`,
    remedy: 'Ignores in gspot.toml cover this file. To check it, run gspot unignore --paths drafts and gspot unignore secrets/gitleaks-staged --paths drafts.',
} as const;
// The default level turns bash/script-layout off, so its ignore keeps no check from the file.
export const LEVEL_OFF_REMEDY = {
    tables: IGNORED_FILE_REMEDY.tables.replace('python/ruff', 'bash/script-layout'),
    remedy: IGNORED_FILE_REMEDY.remedy,
} as const;
export const SUBFOLDER_UNDO_CASES = [
    {
        tables: `[[ignore]]
check = "bash/shellcheck"
paths = ["scripts/entry.sh"]
reason = "The script splits words on purpose."
`,
        undo: 'gspot unignore bash/shellcheck --paths entry.sh',
    },
    {
        tables: `[[ignore]]
check = "bash/shellcheck"
paths = ["!(generated)/**"]
reason = "The script splits words on purpose."
`,
        undo: "gspot unignore bash/shellcheck --paths '../!(generated)/**'",
    },
    {
        tables: String.raw`[[ignore]]
check = "bash/shellcheck"
paths = ['scripts/a\?b.sh', 'tools/\[id\]/**']
reason = "The scripts split words on purpose."
`,
        undo: String.raw`gspot unignore bash/shellcheck --paths 'a\?b.sh' --paths '../tools/\[id\]/**'`,
    },
];
export const SYNTAX_CHECK_TABLES = `[[command_check]]
id = "project/syntax"
command = ["bash", "-n", "{files}"]
paths = ["**/*.sh"]
stage = "manual"
`;
export const UNKNOWN_SUBJECT_CASES = [
    ['unknown/no-such-rule', 'unknown/no-such-rule'],
    ['./missing.sh', 'missing.sh'],
] as const;

// list scopes
export const LIST_SCOPE_SETTINGS = `configurations = ["bash"]
[limits]
max_file_lines = 250
[rule_files]
enabled = false
[[scope]]
path = "api"
configurations = ["bash"]
limits.max_file_lines = 200
[[scope]]
path = "api/worker"
configurations = ["sql"]
`;

// markdownlint catalog
export const MARKDOWNLINT_INSTALLED_FILES = {
    '.gspot/node_modules/markdownlint/package.json': '{"exports":"./lib/exports.mjs"}',
    '.gspot/node_modules/markdownlint/lib/exports.mjs': 'throw new Error("Package code must not run");',
    '.gspot/node_modules/markdownlint/schema/markdownlint-config-schema.json': JSON.stringify({
        properties: { MD026: { description: 'MD026/no-trailing-punctuation : Punctuation : https://example.com' } },
    }),
} as const;
