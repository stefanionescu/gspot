// allowed words
export const VALUE_REASON_WORDS = {
    files: {
        'gspot.toml': `configurations = ["spelling"]
[spelling.allowed_words]
value = "A field of the API schema."
reason = "Another field of the API schema."
`,
    },
    words: { value: 'A field of the API schema.', reason: 'Another field of the API schema.' },
} as const;

// ignores
export const FOLDER_GLOB_IGNORE = { paths: ['fixtures/*'], reason: 'The fixtures hold sample files.' };
export const PATH_ONLY_IGNORE = { paths: ['generated/**'], reason: 'The generator owns these files.' };
export const SECRET_SCAN_IGNORE = {
    check: 'secrets/gitleaks-staged',
    paths: ['tests/keys.json'],
    reason: 'The fixture holds a sample key.',
};

// inherited defaults
export const BASH_FUNCTION_LIMIT = `[limits]
max_function_lines = 59
[limits.bash]
max_function_lines = { value = 50, reason = "Long installers." }
`;
export const POSTGRES_ORIGIN = { kind: 'configuration', name: 'postgres' } as const;

// inherited lists
export const INHERITED_BANNED_WORDS = `[naming]
banned_words = ["dispatcher", "manager"]
[[scope]]
path = "api"
naming.banned_words = ["handler"]
`;
export const INHERITED_SUPABASE_SCHEMAS = `[[scope]]
path = "app"
supabase.schemas = ["api"]
`;
export const PURGECSS_SAFELIST_TABLES = `[site]
allowed_classes = []
[[scope]]
path = "app"
configurations = []
[[scope]]
path = "app/deep"
configurations = []
[[scope]]
path = "sibling"
removed_configurations = { site = "This scope does not use the inherited site checks." }
`;

// inherited paths
export const SETTING_PATH_CASES = [
    {
        name: 'a glob of a scope whose folder holds brackets escapes the folder',
        key: 'test_files',
        value: ['e2e/**'],
        scopePath: 'sites/[brand]',
        joined: [String.raw`sites/\[brand\]/e2e/**`],
    },
    {
        name: 'a source path of a scope whose folder holds brackets keeps the folder as written',
        key: 'postgres.migrations_folder',
        value: 'db',
        scopePath: 'sites/[brand]',
        joined: 'sites/[brand]/db',
    },
    {
        name: 'a glob exclusion of a scope whose folder holds parentheses keeps the exclusion in front',
        key: 'test_files',
        value: ['!dist/**'],
        scopePath: '(app)',
        joined: [String.raw`!\(app\)/dist/**`],
    },
];

// inherited rules
export const INHERITED_STYLELINT_RULES = `[tools.stylelint.rules]
selector-max-id = 0
color-named = ["never", { severity = "error" }]
[[scope]]
path = "app"
configurations = []
tools.stylelint.rules.color-named = ["always-where-possible"]
`;

// scopes
export const FORMAT_SCOPE_SETTINGS = {
    scopes: [{ path: 'api' }],
    tables: `[[scope.format.override]]
paths = ["**/*.py"]
indent_width = 2
`,
} as const;
export const NESTED_SCOPE_SETTINGS = `configurations = ["bash", "swift", "structure"]
[rule_files]
enabled = false
[limits.bash]
max_file_lines = 100
[swift]
allowed_unused_imports = ["Foundation"]
xcode_scheme = "5.0"
[[ignore]]
check = "bash/shellcheck"
rule = "SC2086"
paths = ["api/**"]
reason = "The api scripts pass word lists on purpose."
[[scope]]
path = "api"
configurations = ["bash"]
limits.bash.max_file_lines = 80
swift.xcode_scheme = "6.0"
swift.allowed_unused_imports = ["UIKit"]
[[scope]]
path = "api/v1"
configurations = ["bash"]
limits.bash.max_file_lines = 60
swift.xcode_scheme = "5.0"
swift.allowed_unused_imports = ["SwiftUI"]
[[scope]]
path = "web"
configurations = ["bash"]
`;
export const OPENAPI_EXCLUSION_SETTINGS = {
    level: 'basic',
    rules: true,
    scopes: [{ path: 'api' }],
    tables: 'removed_configurations = { openapi = "This scope does not publish an OpenAPI document." }\n',
} as const;
export const POSTGRES_SCOPE_SETTINGS = {
    level: 'basic',
    rules: true,
    scopes: [{ path: 'api', configurations: ['supabase'] }, { path: 'authored' }],
    tables: 'postgres.client_schemas = ["client"]\n',
} as const;
export const PROJECT_CHOICES = {
    configurations: ['nextjs', 'javascript'],
    removed_configurations: {},
    scope: [
        { path: 'app', configurations: [], removed_configurations: { nextjs: 'The app scope serves no pages.' } },
        { path: 'app/worker', configurations: ['nextjs'], removed_configurations: {} },
        { path: 'required', configurations: [], removed_configurations: { javascript: 'The scope holds no scripts.' } },
    ],
} as const;
export const PROJECT_SCOPE_CASES = [
    { scope: '', name: 'nextjs', selected: true },
    { scope: 'app', name: 'nextjs', selected: false },
    { scope: 'app/child', name: 'nextjs', selected: false },
    { scope: 'app/worker', name: 'nextjs', selected: true },
    { scope: 'sibling', name: 'nextjs', selected: true },
    { scope: 'required', name: 'javascript', selected: true },
] as const;
