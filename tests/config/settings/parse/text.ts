// settings edits
export const INITIAL_SETTINGS = 'configurations = ["bash", "naming", "format"]\n';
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

// settings parse
export const CONFIGURATION_CONFLICTS = [
    {
        text: 'configurations = ["bash"]\nremoved_configurations = { bash = "External checks cover Bash." }\n',
        path: ['configurations'],
    },
    {
        text: `[[scope]]
path = "app"
configurations = ["bash"]
removed_configurations = { bash = "External checks cover Bash." }
`,
        path: ['scope', 0, 'configurations'],
    },
] as const;
export const UNKNOWN_TABLE_FIELDS = [
    { text: '[format]\nlevel = true\n', path: ['format', 'level'], setting: 'format.level' },
    {
        text: `[[scope]]
path = "app"
[scope.format]
level = true
`,
        path: ['scope', 0, 'format', 'level'],
        setting: 'format.level',
    },
    {
        text: `[[tools.eslint.override]]
paths = ["src/**"]
level = true
`,
        path: ['tools', 'eslint', 'override', 0, 'level'],
        setting: 'tools.eslint.override.level',
    },
] as const;
