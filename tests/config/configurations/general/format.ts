export const FORMAT_OVERRIDES_SETTINGS = `level = "all"
configurations = ["format", "javascript"]
[rule_files]
enabled = false
[format]
indent_width = 2
quotes = "double"
semicolons = false
[[format.override]]
paths = ["tests/**"]
quotes = "single"
semicolons = true
[[format.override]]
paths = ["apps/web/**", "!apps/web/exempt.js"]
quotes = "single"
[[format.override]]
paths = ["apps/web/admin/**"]
quotes = "double"
semicolons = true
[[scope]]
path = "apps/web"
[scope.format]
indent_width = 4
[[scope]]
path = "apps/web/admin"
[scope.format]
indent_width = 8
`;
export const PRETTIER_OPTIONS_BY_FILE = [
    { file: 'source.js', tabWidth: 2, singleQuote: false, semi: false, endOfLine: 'lf' },
    { file: 'tests/unit.js', tabWidth: 2, singleQuote: true, semi: true, endOfLine: 'lf' },
    { file: 'apps/web/café note.js', tabWidth: 4, singleQuote: true, semi: false, endOfLine: 'lf' },
    { file: 'apps/web/exempt.js', tabWidth: 4, singleQuote: false, semi: false, endOfLine: 'lf' },
    { file: 'apps/web/admin/page.js', tabWidth: 8, singleQuote: false, semi: true, endOfLine: 'lf' },
] as const;
