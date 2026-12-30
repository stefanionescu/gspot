// field comments
export const FIELD_COMMENT_CASES = [
    {
        name: 'first ignore',
        source: '# Root owner\nlevel="all"\n',
        target: `level="all"
[[ignore]]
check="docs/links"
paths=["docs/**"]
reason="Private documentation"
`,
        expected: `# Root owner
level="all"

[[ignore]]
check = "docs/links"
paths = ["docs/**"]
reason = "Private documentation"
`,
    },
    {
        name: 'unowned prose before deleted key',
        source: `level="all"

# Free regional note

# Second regional note

tool_timeout_seconds=600 # Deleted inline

# Hooks owner
[hooks]
enabled=true
`,
        target: `level = "all"

[hooks]
enabled = true
`,
        expected: `level="all"

# Free regional note

# Second regional note


# Hooks owner
[hooks]
enabled=true
`,
    },
    {
        name: 'maps dotted and blank lines',
        source: `# schema note
# Root
level="all" # Level inline
# Dotted hook
hooks.enabled=true

# Z scope
[[scope]]
path="z/app"

# A check
[[command_check]]
id="a/task"
command=["bun","task.ts"]
paths=["src/**"]
stage="manual"
summary="Old task" # Summary inline

# A scope
[[scope]]
path="a/app"
`,
        target: `level="all"
hooks.enabled=true
[[scope]]
path="z/app"
[[scope]]
path="a/app"
[[command_check]]
id="a/task"
command=["bun","task.ts"]
paths=["src/**"]
stage="manual"
summary="Changed task"
`,
        expected: `# schema note
# Root
level="all" # Level inline
# Dotted hook
hooks.enabled=true

# Z scope
[[scope]]
path="z/app"

# A check
[[command_check]]
id="a/task"
command=["bun","task.ts"]
paths=["src/**"]
stage="manual"
summary="Changed task" # Summary inline

# A scope
[[scope]]
path="a/app"
`,
    },
];

// settings edits
export const AUTHORED_FORMAT = `level = "basic"

# Wide screens.
[format]
print_width = 120
`;
export const COMMENTED_BASH_SETTINGS = `configurations = ["bash"]

# Keep the chosen format.
[format]
print_width = 120
indent_width = 4
`;
export const IGNORE_EDIT = {
    before: `# Authored selection.
configurations = ["security",]
`,
    after: `# Authored selection.
configurations = ["security",]

[[ignore]]
check = "security/semgrep"
rule = "js/file-system-race"
paths = ["sample.js"]
reason = "The sandbox owns its temporary files."
`,
};
export const CRLF_IGNORE_EDIT = {
    before: IGNORE_EDIT.before.replaceAll('\n', '\r\n'),
    after: IGNORE_EDIT.after.replaceAll('\n', '\r\n'),
};
export const INITIAL_SETTINGS = 'configurations = ["bash", "naming", "format"]\n';
export const INSERTED_CI_SETTINGS = `level = "basic"

[ci]
enabled = true

# Wide screens.
[format]
print_width = 120
`;
export const LIST_LAYOUTS = [
    {
        name: 'format.indent_width',
        source: `${INITIAL_SETTINGS}
[format]
print_width = 40
indent_width = 2
`,
        expected: `${INITIAL_SETTINGS}test_files = [
  "generated/first/**",
  "generated/second/**",
]

[format]
print_width = 40
indent_width = 2

[naming]
banned_words = ["alpha", "beta"]
`,
    },
    {
        name: 'a format override for the TOML files',
        source: `${INITIAL_SETTINGS}
[format]
print_width = 40
indent_width = 2

[[format.override]]
paths = ["**/*.toml"]
indent_width = 4
`,
        expected: `${INITIAL_SETTINGS}test_files = [
    "generated/first/**",
    "generated/second/**",
]

[format]
print_width = 40
indent_width = 2

[[format.override]]
paths = ["**/*.toml"]
indent_width = 4

[naming]
banned_words = ["alpha", "beta"]
`,
    },
] as const;
export const SCOPE_SETTING_WRITES = [
    ['a dotted key', 'limits.max_file_lines = 100'],
    ['an inline table', 'limits = { max_file_lines = 100 }'],
] as const;
export const SEMGREP_IGNORE = {
    check: 'security/semgrep',
    rule: 'js/file-system-race',
    paths: ['sample.js'],
    reason: 'The sandbox owns its temporary files.',
};
export const UPDATED_BASH_SETTINGS = `level = "all"
configurations = ["bash"]

# Keep the chosen format.
[format]
print_width = 120
indent_width = 4
`;

// settings parse
export const CONFIGURATION_CONFLICTS = [
    {
        text: 'configurations = ["bash"]\nremoved_configurations = { bash = "External checks cover Bash." }\n',
        keyPath: ['configurations'],
    },
    {
        text: `[[scope]]
path = "app"
configurations = ["bash"]
removed_configurations = { bash = "External checks cover Bash." }
`,
        keyPath: ['scope', 0, 'configurations'],
    },
] as const;
export const RAISED_FILE_LIMIT = `configurations = ["bash"]
[limits]
max_file_lines = 1000
`;
export const UNKNOWN_TABLE_FIELDS = [
    { text: '[format]\nlevel = true\n', keyPath: ['format', 'level'], setting: 'format.level' },
    {
        text: `[[scope]]
path = "app"
[scope.format]
level = true
`,
        keyPath: ['scope', 0, 'format', 'level'],
        setting: 'format.level',
    },
    {
        text: `[[tools.eslint.override]]
paths = ["src/**"]
level = true
`,
        keyPath: ['tools', 'eslint', 'override', 0, 'level'],
        setting: 'tools.eslint.override.level',
    },
] as const;
