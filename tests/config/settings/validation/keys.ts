// key validation
export const CONFLICT_MESSAGE =
    'The configurations sql and alternate-sql set sql.dialect to different values. Set it yourself in gspot.toml to decide.';
export const INVALID_MARKDOWNLINT_NAMES = [
    { name: 'no-hard-tabs', value: { spaces_per_tab: 4 } },
    { name: 'default', value: false },
    { name: 'whitespace', value: {} },
];
export const SCOPE_CONFIGURATION_SETTINGS = [
    {
        name: 'a sibling configuration does not expose its settings to another scope',
        text: `configurations = ["bash"]
[[scope]]
path = "database"
configurations = ["sql"]
[[scope]]
path = "web"
[scope.sql]
dialect = "sqlite"
`,
        errors: ['gspot.toml:8: scope.1.sql.dialect:'],
    },
    {
        name: 'a selected scope exposes its own configuration settings',
        text: `configurations = ["bash"]
[[scope]]
path = "database"
configurations = ["sql"]
[scope.sql]
dialect = "sqlite"
[[scope]]
path = "web"
`,
        errors: [],
    },
    {
        name: 'root settings remain available to a scope that selects their configuration',
        text: `configurations = ["bash"]
[sql]
dialect = "sqlite"
[[scope]]
path = "database"
configurations = ["sql"]
[[scope]]
path = "web"
`,
        errors: [],
    },
] as const;
export const SQL_DIALECT_SCOPES = `
[[scope]]
path = "app"
configurations = ["sql"]
sql.dialect = "sqlite"
[[scope]]
path = "app/db"
configurations = ["sql"]
[[scope]]
path = "other"
configurations = ["sql"]
`;

// setting rules
export const SETTING_RULE_OPTIONS = [
    {
        tables: '[tools.eslint.rules]\ncomplexity = [40]\n',
        rule: 'complexity',
        setting: 'limits.max_cyclomatic_complexity',
        start: 'gspot.toml:3: tools.eslint.rules.complexity:',
    },
    {
        tables: `[[tools.eslint.override]]
paths = ["src/**"]
rules = { max-lines = [{ max = 900 }] }
`,
        rule: 'max-lines',
        setting: 'limits.max_file_lines',
        start: 'gspot.toml:4: tools.eslint.override.0.rules.max-lines:',
    },
    {
        tables: `[[scope]]
path = "app"
[scope.tools.eslint.rules]
"gspot/no-identical-functions" = [50]
`,
        rule: 'gspot/no-identical-functions',
        setting: 'structure.min_duplicate_lines',
        start: 'gspot.toml:5: scope.0.tools.eslint.rules.gspot/no-identical-functions:',
    },
    {
        tables: '[tools.eslint.rules]\n"gspot/no-trivial-files" = [{ max = 4 }]\n',
        rule: 'gspot/no-trivial-files',
        setting: 'structure.reexports and limits.max_index_exports',
        start: 'gspot.toml:3: tools.eslint.rules.gspot/no-trivial-files:',
    },
] as const;
