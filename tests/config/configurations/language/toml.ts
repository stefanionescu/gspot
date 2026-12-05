export const TOML_INDENT_OVERRIDES = [
    {
        name: 'a format override for the TOML files',
        tables: `[format]
indent_width = 2

[[format.override]]
paths = ["**/*.toml"]
indent_width = 4
`,
        indent: ' '.repeat(4),
    },
    {
        name: 'the later of two format overrides that match the TOML files',
        tables: `[format]
indent_width = 2

[[format.override]]
paths = ["**/*.toml"]
indent_width = 3

[[format.override]]
paths = ["**/*"]
indent_width = 4
`,
        indent: ' '.repeat(4),
    },
] as const;
