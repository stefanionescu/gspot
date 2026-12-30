// carryover rows
export const MISSING_PRETTIER_IMPORT = "import missing from './missing.mjs';\nexport default missing;\n";
export const CARRYOVER_ROW_CASES = [
    {
        name: 'options for a markdownlint rule that gspot turns off',
        files: { '.markdownlint.jsonc': '{ "MD013": { "line_length": 120 } }', 'README.md': '# Example\n' },
        path: '.markdownlint.jsonc',
        row: { dropped: ['MD013'], reasons: [] },
    },
    {
        name: 'a markdownlint rule that gspot turns off too',
        files: { '.markdownlint.jsonc': '{ "MD013": false }', 'README.md': '# Example\n' },
        path: '.markdownlint.jsonc',
        row: { covered: 1, reasons: [] },
    },
    {
        name: 'a markdownlint-cli2 file with no rules',
        files: { '.markdownlint-cli2.jsonc': '{ "globs": ["**/*.md"] }', 'README.md': '# Example\n' },
        path: '.markdownlint-cli2.jsonc',
        row: { dropped: ['globs'] },
    },
    {
        name: 'a markdownlint rule alias',
        files: {
            '.markdownlint.json': '{ "line-length": { "line_length": 120 }, "MD033": false }',
            'README.md': '# Example\n',
        },
        path: '.markdownlint.json',
        row: { covered: 1, dropped: ['MD013'] },
    },
    {
        name: 'a markdownlint value that is no table of options',
        files: { '.markdownlint.json': '{ "MD024": "warning" }', 'README.md': '# Example\n' },
        path: '.markdownlint.json',
        row: { dropped: ['MD024'] },
    },
    {
        name: 'a markdownlint rule turned on without the options of gspot',
        files: { '.markdownlint.json': '{ "MD024": true }', 'README.md': '# Example\n' },
        path: '.markdownlint.json',
        row: { dropped: ['MD024'] },
    },
    {
        name: 'a markdownlint file that does not parse',
        files: { '.markdownlint.json': '{ nope', 'README.md': '# Example\n' },
        path: '.markdownlint.json',
        row: { dropped: ['the whole file, which gspot could not read'] },
    },
    {
        name: 'the Ruff quote style preserve',
        files: { 'ruff.toml': '[format]\nquote-style = "preserve"\n', 'main.py': 'VALUE = 1\n' },
        path: 'ruff.toml',
        row: { dropped: ['format.quote-style'] },
    },
    {
        name: 'a Ruff file that does not parse',
        files: { 'ruff.toml': 'select = [\n', 'main.py': 'VALUE = 1\n' },
        path: 'ruff.toml',
        row: { dropped: ['the whole file, which gspot could not read'] },
    },
    {
        name: 'a Ruff rule that a carried selector holds',
        files: { 'ruff.toml': 'select = ["E", "F", "T20"]\nignore = ["E501"]\n', 'main.py': 'VALUE = 1\n' },
        path: 'ruff.toml',
        row: { carried: ['E', 'ignore E501'], reasons: [] },
    },
    {
        name: 'Ruff rules that the selector ALL holds',
        files: {
            'ruff.toml': `[lint]
select = ["ALL"]
ignore = ["E", "D"]
`,
            'main.py': 'VALUE = 1\n',
        },
        path: 'ruff.toml',
        row: { carried: ['ALL', 'ignore E', 'ignore D'], reasons: [] },
    },
    {
        name: 'the prettier key of package.json',
        files: {
            'package.json': '{"prettier":{"singleQuote":true,"quoteProps":"consistent"}}',
            'source.js': 'export const value = 1;\n',
        },
        path: 'package.json',
        row: { carried: ['singleQuote'], dropped: ['quoteProps'] },
    },
    {
        name: 'a shared Prettier config that package.json names',
        files: { 'package.json': '{"prettier":"@example/style"}', 'source.js': 'export const value = 1;\n' },
        path: 'package.json',
        row: { dropped: ['prettier'] },
    },
    {
        name: 'Prettier widths that gspot.toml cannot hold',
        files: { '.prettierrc.json': '{"tabWidth":0,"printWidth":100000}', 'source.js': 'export const value = 1;\n' },
        path: '.prettierrc.json',
        row: { dropped: ['tabWidth', 'printWidth'] },
    },
    {
        name: 'a package of a workspace with a value that does not fit',
        files: {
            'package.json': '{"private":true}',
            'packages/web/package.json': '{"dependencies":{"react":19}}',
            'packages/web/source.js': 'export const value = 1;\n',
        },
        path: 'packages/web/package.json',
        row: { tool: 'gspot', dropped: ['the whole file, which gspot could not read'] },
    },
    {
        name: 'a CI file that does not parse',
        files: { '.gitlab-ci.yml': 'quality: [unterminated', 'source.js': 'export const value = 1;\n' },
        path: '.gitlab-ci.yml',
        row: { tool: 'gspot', dropped: ['the whole file, which gspot could not read'] },
    },
    {
        name: 'a Prettier file under the prettier key of package.json',
        files: {
            '.prettierrc.json': '{"tabWidth":4}',
            'package.json': '{"private":true,"prettier":{"printWidth":100}}',
            'source.js': 'export const value = 1;\n',
        },
        path: '.prettierrc.json',
        row: { carried: [], dropped: ['tabWidth'] },
    },
    {
        name: 'a second Prettier file',
        files: {
            '.prettierrc.json': '{"tabWidth":3}',
            '.prettierrc.yaml': 'printWidth: 110\n',
            'source.js': 'export const value = 1;\n',
        },
        path: '.prettierrc.yaml',
        row: { carried: [], dropped: ['printWidth'] },
    },
    {
        name: 'an EditorConfig width under a Prettier file',
        files: {
            '.prettierrc.json': '{"tabWidth":2}',
            '.editorconfig': `[*]
indent_size = 8
max_line_length = 100
`,
            'source.js': 'export const value = 1;\n',
        },
        path: '.editorconfig',
        row: { carried: ['max_line_length'], dropped: ['indent_size'] },
    },
    {
        name: 'an EditorConfig width that gspot.toml cannot hold',
        files: { '.editorconfig': '[*]\nmax_line_length = 9999\n', 'source.js': 'export const value = 1;\n' },
        path: '.editorconfig',
        row: { dropped: ['max_line_length'] },
    },
    {
        name: 'an EditorConfig indent and section',
        files: {
            '.editorconfig': `[*]
indent_style = tab
[*.md]
indent_size = 4
`,
            'README.md': '# Example\n',
            'source.js': 'export const value = 1;\n',
        },
        path: '.editorconfig',
        row: { carried: ['indent_style', 'sections'], dropped: [] },
    },
    {
        name: 'a Prettier script that does not load',
        files: {
            'prettier.config.mjs': MISSING_PRETTIER_IMPORT,
            'source.js': 'export const value = 1;\n',
        },
        path: 'prettier.config.mjs',
        row: { dropped: ['the whole file, which gspot could not read'] },
    },
    {
        name: 'a JSON5 Prettier file',
        files: { '.prettierrc.json5': '{ printWidth: 100 }\n', 'source.js': 'export const value = 1;\n' },
        path: '.prettierrc.json5',
        row: { carried: ['printWidth'], dropped: [] },
    },
    {
        name: 'an EditorConfig line width of off, which gspot.toml cannot hold',
        files: {
            '.editorconfig': `[*]
max_line_length = 100
[*.md]
max_line_length = off
`,
            'README.md': '# Example\n',
            'source.js': 'export const value = 1;\n',
        },
        path: '.editorconfig',
        row: { dropped: ['max_line_length'] },
    },
    {
        name: 'an EditorConfig line setting that differs from what gspot writes',
        files: {
            '.editorconfig': `[*]
end_of_line = lf
[*.bat]
end_of_line = crlf
`,
            'run.bat': 'echo done\n',
        },
        path: '.editorconfig',
        row: { dropped: ['end_of_line'] },
    },
    {
        name: 'the excludeFiles of a Prettier override',
        files: {
            '.prettierrc': '{"overrides":[{"files":"*.js","excludeFiles":"vendor/**","options":{"semi":false}}]}\n',
            'source.js': 'export const value = 1;\n',
        },
        path: '.prettierrc',
        row: { dropped: ['excludeFiles'] },
    },
] as const;

// markdownlint carryover
export const MARKDOWNLINT_FILE_ORDER_SAMPLE = {
    files: {
        '.markdownlint.json': '{ "MD001": false }\n',
        '.markdownlint.jsonc': '{ "MD024": { "siblings_only": false } }\n',
    },
    tools: { markdownlint: { rules: { MD024: { siblings_only: false } } } },
    unread: '.markdownlint.json',
} as const;
export const MARKDOWNLINT_SCRIPT_SAMPLE = {
    files: { '.markdownlint.cjs': 'module.exports = { MD013: false };\n' },
    path: '.markdownlint.cjs',
} as const;

// user rule reads
export const USER_RULE_READ_SAMPLES = [
    {
        name: 'a stylelint key beside a .stylelintrc.json',
        files: { '.stylelintrc.json': '{"rules":{}}\n', 'package.json': '{"stylelint":{"rules":{}}}\n' },
        path: 'package.json',
        others: ['.stylelintrc.json'],
    },
    {
        name: 'a stylelint key alone',
        files: { 'package.json': '{"stylelint":{"rules":{}}}\n' },
        path: 'package.json',
        others: [],
    },
    {
        name: 'a root config beside the config of a project',
        files: {
            'package.json': '{"private":true}\n',
            'stylelint.config.mjs': 'export default { rules: {} };\n',
            'apps/web/package.json': '{"private":true}\n',
            'apps/web/stylelint.config.mjs': 'export default { rules: {} };\n',
        },
        path: 'stylelint.config.mjs',
        others: [],
    },
] as const;
