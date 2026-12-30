import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { STYLELINT_PACKAGE_JSON } from '#tests/config/setup/configurations.ts';
import { MISSING_PRETTIER_IMPORT } from '#tests/config/generation/carryover.ts';

// config conflicts
export const INVALID_CSS = `a {
    invalid-property: 1;
}
`;
export const REPLACED_CONFIG_DELETIONS = [
    { path: '.shellcheckrc' },
    { path: '.prettierrc' },
    { path: '.eslintrc.json' },
    { path: 'typos.toml' },
] as const;
export const REPLACED_PYPROJECT_TABLES = [
    {
        configuration: 'python',
        table: 'tool.basedpyright',
        text: '[tool.basedpyright]\ntypeCheckingMode = "basic"\n',
        source: { file: 'main.py', text: 'VALUE = 1\n' },
        generated: 'pyrightconfig.json',
    },
    {
        configuration: 'sql',
        table: 'tool.sqlfluff',
        text: '[tool.sqlfluff.core]\ndialect = "postgres"\n',
        source: { file: 'query.sql', text: 'SELECT 1;\n' },
        generated: `${GSPOT_PATHS.configurations}/sql/sqlfluff.cfg`,
    },
] as const;
export const SHARED_SETUP_CONFIG = `[flake8]
ignore = E501

[sqlfluff]
exclude_rules = LT01
`;
export const STYLELINT_REPLACEMENT_CASES = [
    {
        name: 'a root package field',
        scope: '',
        packageText: STYLELINT_PACKAGE_JSON,
        configurations: ['css'],
        changed: ['package.json'],
        unchangedFiles: [],
    },
    {
        name: 'a scoped package field',
        scope: 'app',
        packageText: STYLELINT_PACKAGE_JSON,
        configurations: ['gspot'],
        changed: ['app/package.json'],
        unchangedFiles: [],
    },
    {
        name: 'a standalone file',
        scope: '',
        packageText: '{"private":true,"type":"module"}',
        configurations: ['css'],
        changed: [],
        unchangedFiles: [{ path: 'package.json', text: '{"private":true,"type":"module"}' }],
    },
] as const;

// defaults
export const DEFAULT_CASES = [
    {
        name: `scope restores default after parent override`,
        source: `[format]
indent_width=2
[[scope]]
path="app"
format.indent_width=4
[[scope]]
path="app/worker"
format.indent_width=4
[[scope]]
path="notes"
format.indent_width=2
`,
        expected: `[format]
indent_width = 2

[[scope]]
path = "app"
format = { indent_width = 4 }

[[scope]]
path = "app/worker"

[[scope]]
path = "notes"
`,
    },
    {
        name: `language default restores root limit`,
        source: `[limits]
max_file_lines={value=500,reason="Reviewed root files need this ceiling."}
[[scope]]
path="app"
limits.python.max_file_lines=300
[[scope]]
path="app/worker"
limits.python.max_file_lines=300
`,
        expected: `[limits]
max_file_lines = { value = 500, reason = "Reviewed root files need this ceiling." }

[[scope]]
path = "app"
limits = { python = { max_file_lines = 300 } }

[[scope]]
path = "app/worker"
`,
    },
] as const;

// file plan
export const QUALITY_PACKAGE_FILES = {
    'package.json': '{"name":"shop","private":true,"type":"module","dependencies":{"react":"19.0.0"}}\n',
    'src/app.tsx': 'export const App = () => null;\n',
    'quality/package.json': '{"name":"shop-quality","private":true,"dependencies":{"ts-morph":"26.0.0"}}\n',
    'quality/check.ts': 'export const value = 1;\n',
    '.commitlintrc.json': '{"extends":["@commitlint/config-conventional"]}\n',
} as const;

// format overrides
export const PRETTIER_FORMAT_OPTIONS = {
    quotes: 'double',
    override: [{ paths: ['**/*.ts', 'src/**/*.css'], indent_width: 2, print_width: 100 }],
} as const;
export const RUFF_FORMAT_OPTIONS = `[project]
name = "app"

[tool.ruff]
line-length = 100
indent-width = 3

[tool.ruff.format]
quote-style = "single"
indent-style = "tab"
`;

// init pin
export const INIT_PIN_CASES = [
    {
        name: 'a package.json with no dependency and no script file',
        files: { 'package.json': '{"name":"scripts","bin":{"run":"run.sh"}}\n', 'run.sh': '#!/bin/sh\nexit 0\n' },
        pinPath: 'mise.toml',
    },
    {
        name: 'a package.json with only optional dependencies',
        files: { 'package.json': '{"name":"scripts","optionalDependencies":{"fsevents":"2.3.3"}}\n' },
        pinPath: 'package.json',
    },
] as const;

// prettier format
export const FORMAT_FILE_CASES = [
    {
        name: 'partial Prettier JSON configuration',
        files: { '.prettierrc.json': '{"tabWidth":3}' },
        expected: { indent_width: 3, print_width: 80, quotes: 'double' },
    },
    {
        name: 'Prettier .prettierrc configuration',
        files: { '.prettierrc': 'printWidth: 100\ntabWidth: 4\n' },
        expected: { indent_width: 4, print_width: 100 },
    },
    {
        name: 'Prettier .prettierrc.json5 configuration',
        files: { '.prettierrc.json5': '{ printWidth: 100, tabWidth: 4, }\n' },
        expected: { indent_width: 4, print_width: 100 },
    },
    {
        name: 'Prettier ignore file beside EditorConfig',
        files: {
            '.prettierignore': 'dist/\n',
            '.editorconfig': `[*]
indent_size = 4
max_line_length = 100
`,
        },
        expected: { indent_width: 4, print_width: 100 },
    },
    {
        name: 'Prettier .prettierrc.toml configuration',
        files: { '.prettierrc.toml': 'printWidth = 100\ntabWidth = 4\n' },
        expected: { indent_width: 4, print_width: 100 },
    },
    {
        name: 'Prettier package configuration',
        files: { 'package.json': '{"prettier":{"tabWidth":6,"printWidth":100,"singleQuote":true}}' },
        expected: { indent_width: 6, print_width: 100, quotes: 'single' },
    },
    {
        name: 'EditorConfig project settings and section overrides',
        files: {
            '.editorconfig': `[*]
indent_size = 4
[*.json]
indent_size = 2
`,
            'data.json': '{}\n',
        },
        expected: { indent_width: 4, override: [{ paths: ['**/*.json'], indent_width: 2 }] },
    },
    {
        name: 'EditorConfig before declared Prettier defaults',
        files: {
            'package.json': '{"devDependencies":{"prettier":"3.8.1"}}',
            '.editorconfig': `root = true
[*]
indent_size = 6
max_line_length = 96
`,
        },
        expected: { indent_width: 6, print_width: 96, quotes: 'double' },
    },
] as const;
export const FORMAT_WORKSPACE_FILES = {
    'package.json': '{"private":true,"workspaces":["app","app/deep","sibling"]}',
    'app/package.json': '{"private":true}',
    'app/deep/package.json': '{"private":true}',
    'sibling/package.json': '{"private":true}',
} as const;
export const PRETTIER_KEY_SAMPLE = {
    files: { '.prettierrc': '{"semi": true}', 'package.json': '{"prettier": {"semi": false}}' },
    format: { semicolons: false },
} as const;
export const SCOPE_FORMAT_FILES = {
    '.prettierrc.json': '{"tabWidth":2,"printWidth":90,"singleQuote":false}',
    'app/.prettierrc.json': '{"tabWidth":6,"printWidth":100,"singleQuote":true}',
    'app/source.js': 'export const app = 1;\n',
    'app/deep/source.js': 'export const deep = 1;\n',
    'sibling/source.js': 'export const sibling = 1;\n',
} as const;
export const UNREADABLE_PRETTIER_FILES = [
    { path: 'prettier.config.mjs', text: MISSING_PRETTIER_IMPORT },
    { path: '.prettierrc.json5', text: '// formatting\n{ tabWidth: 4, }\n' },
] as const;

// setup report
export const WORKSPACE_PYTHON_FILES = {
    'package.json': '{"private":true,"workspaces":["service"]}',
    'source.ts': 'export {};\n',
    'service/package.json': '{"private":true}',
    'service/main.py': 'value = 1\n',
} as const;
