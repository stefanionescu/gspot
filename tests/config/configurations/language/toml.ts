export const TOML_FORMAT = '[format]\nindent_width = 2\n';
export const TOML_INDENT_OVERRIDES = [
    {
        name: 'a matching TOML override',
        tables: `[[format.override]]
paths = ["**/*.toml"]
indent_width = 3
`,
        indent: ' '.repeat(3),
    },
    {
        name: 'the last matching override',
        tables: `[[format.override]]
paths = ["**/*.toml"]
indent_width = 3

[[format.override]]
paths = ["**/*"]
indent_width = 4
`,
        indent: ' '.repeat(4),
    },
    {
        name: 'a tab override regardless of the default width',
        tables: `[[format.override]]
paths = ["**/*.toml"]
indent_style = "tab"
`,
        indent: '\t',
    },
    {
        name: 'the project when an override only matches Python files',
        tables: `[[format.override]]
paths = ["**/*.py"]
indent_width = 4
`,
        indent: ' '.repeat(2),
    },
] as const;
