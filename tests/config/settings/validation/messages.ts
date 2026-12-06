export const INVALID_SETTING_LOCATIONS = [
    {
        name: 'a plugin version with a v prefix',
        text: `configurations = ["css"]
[[tools.stylelint.plugins]]
package = "stylelint-acme"
version = "v1.2.3"
rules = {}
`,
        start: 'gspot.toml:4: tools.stylelint.plugins.0.version:',
    },
    {
        name: 'a record list of an unknown table',
        text: `level = "all"

[[naming.absent]]
paths = ["first/**"]

[[naming.absent]]
paths = ["second/**"]
`,
        start: 'gspot.toml:3: naming.absent: There is no setting called naming.absent.',
    },
    {
        name: 'an unknown root key',
        text: '# The repository settings.\nnope = true\n',
        start: 'gspot.toml:2: nope: There is no setting called nope.',
    },
    { name: 'a wrong root enum type', text: '# The repository settings.\nlevel = 5\n', start: 'gspot.toml:2: level:' },
    {
        name: 'a wrong numeric setting',
        text: `# The repository settings.
[format]
indent_width = "wide"
`,
        start: 'gspot.toml:3: format.indent_width:',
    },
    {
        name: 'a wrong scope value after another record',
        text: `[[scope]]
path = "first"
[[scope]]
path = "second"
[scope.format]
indent_width = "wide"
`,
        start: 'gspot.toml:6: scope.1.format.indent_width:',
    },
    {
        name: 'a wrong inline reasoned value',
        text: '[limits]\nmax_file_lines = { value = "large", reason = "The generated source has more lines." }\n',
        start: 'gspot.toml:2: limits.max_file_lines.value:',
    },
    {
        name: 'an unknown key in a reasoned value table',
        text: `[limits.max_file_lines]
value = 400
reason = "Legacy files."
other = 1
`,
        start: 'gspot.toml:4: limits.max_file_lines.other: There is no setting called limits.max_file_lines.other. Write limits.max_file_lines = { value = ..., reason = "<why>" }.',
    },
    {
        name: 'an unknown key in an inline reasoned value',
        text: '[structure]\nmin_duplicate_lines = { value = 4, reason = "Small blocks.", other = 1 }\n',
        start: 'gspot.toml:2: structure.min_duplicate_lines.other: There is no setting called structure.min_duplicate_lines.other. Write structure.min_duplicate_lines = { value = ..., reason = "<why>" }.',
    },
    {
        name: 'an inline reasoned value without its reason',
        text: '[limits]\nmax_file_lines = { value = 400 }\n',
        start: 'gspot.toml:2: limits.max_file_lines: limits.max_file_lines needs a reason. Write limits.max_file_lines = { value = ..., reason = "<why>" }.',
    },
    {
        name: 'an inline reasoned value without its value',
        text: '[limits]\nmax_file_lines = { reason = "Legacy files." }\n',
        start: 'gspot.toml:2: limits.max_file_lines: limits.max_file_lines needs a value.',
    },
    {
        name: 'an inline reasoned value without its reason in a scope',
        text: `[[scope]]
path = "app"
[scope.limits]
max_file_lines = { value = 400 }
`,
        start: 'gspot.toml:4: scope.0.limits.max_file_lines: limits.max_file_lines needs a reason.',
    },
    {
        name: 'a negative percentage, with the range a percentage takes',
        text: '[coverage]\nmin_line_percent = -5\n',
        start: 'gspot.toml:2: coverage.min_line_percent: The value -5 is not valid for coverage.min_line_percent. Use a number from 0 to 100.',
    },
    {
        name: 'a zero for a positive whole number, with the least value the setting takes',
        text: '[structure]\nmin_duplicate_lines = 0\n',
        start: 'gspot.toml:2: structure.min_duplicate_lines: The value 0 is not valid for structure.min_duplicate_lines. Use a whole number of 1 or more.',
    },
] as const;
export const KEY_PATH_CASES = [
    {
        name: 'a package tag used as a license version',
        configurations: ['licenses'],
        options: {
            tables: `[[licenses.allowed_package]]
name = "example"
version = "latest"
reason = "Reviewed its MIT license."
`,
        },
        start: 'gspot.toml:4: licenses.allowed_package.0.version:',
        correction: ['"latest"', '"^1.2.3"'],
    },
    {
        name: 'an invalid naming exception regular expression',
        configurations: ['naming'],
        options: {
            tables: `[[naming.exception]]
paths = ["src/**"]
ignored_names_pattern = "("
reason = "The library exports these reviewed names."
`,
        },
        start: 'gspot.toml:4: naming.exception.0.ignored_names_pattern:',
        correction: ['"("', '"^_"'],
    },
    {
        name: 'empty override paths',
        configurations: ['javascript'],
        options: {
            rules: true,
            tables: `[[tools.eslint.override]]
paths = []
rules = {eqeqeq = ["always"]}
`,
        },
        correction: ['paths = []', 'paths = ["src"]'],
        start: 'gspot.toml:3: tools.eslint.override.0.paths: The value [] is not valid for tools.eslint.override.0.paths.',
    },
    {
        name: 'numeric rule options',
        configurations: ['javascript'],
        options: {
            rules: true,
            tables: `[[tools.eslint.override]]
paths = ["src"]
rules = {eqeqeq = 0}
`,
        },
        correction: ['eqeqeq = 0', 'eqeqeq = ["always"]'],
        start: 'gspot.toml:4: tools.eslint.override.0.rules.eqeqeq:',
    },
] as const;
