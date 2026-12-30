import { STRICT_COMPILER_OPTIONS } from '#tests/config/setup/languages.ts';
import { MODULE_PACKAGE } from '#tests/config/configurations/language/javascript/base-selectors.ts';

// configuration blocks
export const BANNED_FS_IMPORT =
    '[scope.javascript]\nbanned_imports = [{ name = "node:fs", message = "Use the storage service." }]\n';
export const COMPONENT_FILES = {
    'Card.vue': '<template><p>{{ count }}</p></template>\n<script setup lang="ts">const count: number = 1;</script>\n',
    'Card.svelte': '<script lang="ts">const count: number = 1;</script>\n<p>{count}</p>\n',
    'Card.astro': `---
const count: number = 1;
---
<p>{count}</p>
`,
} as const;
export const MATCHING_SCOPE_SETTINGS = `[[scope]]
path = "same"
configurations = []
[[scope]]
path = "same/deep"
configurations = []
[[scope]]
path = "different"
configurations = []
test_files = ["custom/**"]
`;
export const TEST_FILE_SCOPES = `test_files = [ "**/qa/**" ]

[[scope]]
path = "app"
test_files = [ "verification/**" ]

[[scope]]
path = "app/deep"

[[scope]]
path = "sibling"
removed_configurations = { translations = "This scope does not translate its UI text." }
`;

// drizzle
export const DRIZZLE_SCOPE_SETTINGS = {
    level: 'all',
    rules: true,
    scopes: [{ path: 'app', configurations: ['drizzle'] }],
    tables: '[scope.drizzle]\nclient_names = ["connection"]\n',
} as const;

// environment readers
export const ENVIRONMENT_CASES = [
    { source: 'const port = process.env.PORT;\n', rule: 'n/no-process-env' },
    { source: 'const port = Bun.env.PORT;\n', rule: 'no-restricted-properties' },
    { source: "const port = Deno.env.get('PORT');\n", rule: 'no-restricted-properties' },
    { source: 'const port = import.meta.env.PORT;\n', rule: 'gspot/restricted-syntax' },
] as const;
export const ENVIRONMENT_TABLES = `[structure]
environment_readers = ["config/**", "app/src/env/**", "literal/config/**"]

[[scope]]
path = "app"
configurations = ["typescript"]

[[scope]]
path = "sibling"
configurations = ["typescript"]

[[scope]]
path = "app/deep"
configurations = ["typescript"]

[[scope]]
path = "literal"
configurations = ["typescript"]
`;

// levels
export const DUPLICATE_RULE_OPTIONS_CASE = {
    kept: 'gspot/no-unthrown-error',
    tables: '[tools.eslint.rules]\n"gspot/no-unthrown-error" = []\n',
} as const;
export const ESLINT_RULE_SETTING_CASES = [
    {
        kept: 'gspot/no-unthrown-error',
        tables: `[[ignore]]
check = "javascript/eslint"
rule = "no-new"
reason = "The sample builds objects for their side effects."
`,
    },
    { kept: 'gspot/no-switch-case-labels', tables: '[tools.eslint.rules]\n"no-labels" = [{ allowLoop = true }]\n' },
] as const;

// limits
const COMMENTED_MODULE = `/**
 * The port of the service.
 */

// The port can change at start.
export const port = 8080;
export const note = \`
// inside a template literal
\`;

/* A block comment
   that spans lines. */

export const host = 'localhost';
`;
// The fifth code line stands on line 14, after blank lines and comment-only lines.
export const COMMENTED_MODULE_CASE = {
    files: { 'example.js': COMMENTED_MODULE, 'example.ts': COMMENTED_MODULE },
    settings: '[limits]\nmax_file_lines = 4\n',
    findings: [
        { file: 'example.js', rule: 'max-lines', line: 14 },
        { file: 'example.ts', rule: 'max-lines', line: 14 },
    ],
};
const JAVASCRIPT_SUM = 'export function add(first, second, third) { return first + second + third; }\n';
export const PARAMETER_LIMIT_CASES = [
    {
        languages: 'TypeScript',
        settings: `[[scope]]
path = "child"
[scope.limits.typescript]
max_function_parameters = 2
`,
        reported: ['child/example.ts'],
    },
    {
        languages: 'JavaScript and TypeScript',
        settings: `[[scope]]
path = "child"
limits.max_function_parameters = 2
`,
        reported: ['child/example.js', 'child/example.ts'],
    },
] as const;
const TYPESCRIPT_SUM =
    'export function add(first: number, second: number, third: number) { return first + second + third; }\n';
export const PARAMETER_LIMIT_FILES = {
    'example.js': JAVASCRIPT_SUM,
    'example.ts': TYPESCRIPT_SUM,
    'child/example.js': JAVASCRIPT_SUM,
    'child/example.ts': TYPESCRIPT_SUM,
    'child/pair.js': 'export function add(first, second) { return first + second; }\n',
    'child/pair.ts': 'export function add(first: number, second: number) { return first + second; }\n',
};

// rule tables
export const DUPLICATE_RULE_CASES = [
    {
        file: 'empty-regex.js',
        source: 'export const pattern = /[]/;\n',
        kept: 'regexp/no-empty-character-class',
        rules: ['no-empty-character-class', 'regexp/no-empty-character-class'],
    },
    {
        file: 'unused.ts',
        source: 'export function run() { const unused = 1; return 2; }\n',
        kept: '@typescript-eslint/no-unused-vars',
        rules: ['no-unused-vars', '@typescript-eslint/no-unused-vars'],
    },
    {
        file: 'empty.test.js',
        source: `import { test } from '@jest/globals';

test('counts the rows', () => {});
`,
        kept: 'jest/expect-expect',
        rules: ['gspot/require-test-assertions', 'jest/expect-expect'],
    },
] as const;
export const DUPLICATE_RULE_FILES = {
    'package.json': MODULE_PACKAGE,
    'tsconfig.json':
        '{"compilerOptions":{"target":"ESNext","module":"NodeNext","moduleResolution":"NodeNext","types":[]},"include":["*.ts"]}\n',
} as const;
export const ESNEXT_TSCONFIG =
    '{"compilerOptions":{"strict":true,"target":"esnext","lib":["esnext"]},"include":["*.ts"]}';

// typed rules
const PORT_SOURCE = `// The port the service listens on.

/** The port, read once. */
export const port = Number("8080") as number;
`;
export const TYPED_RULE_PROJECTS = [
    {
        name: 'a root TypeScript project',
        configurations: ['typescript'],
        tables: '',
        files: {
            'package.json': MODULE_PACKAGE,
            'tsconfig.json': '{"compilerOptions":{"strict":true,"noEmit":true},"include":["**/*.ts"]}\n',
            'source.ts': PORT_SOURCE,
        },
        file: 'source.ts',
    },
    {
        name: 'a TypeScript scope under a root without TypeScript',
        configurations: [],
        tables: `[[scope]]
path = "api"
configurations = [ "typescript" ]
`,
        files: {
            'package.json': '{"name":"example","private":true,"type":"module","workspaces":["api"]}\n',
            'api/package.json': '{"name":"api","private":true,"type":"module"}\n',
            'api/tsconfig.json': `${JSON.stringify({ compilerOptions: STRICT_COMPILER_OPTIONS, include: ['src'] })}\n`,
            'api/src/port.ts': PORT_SOURCE,
        },
        file: 'api/src/port.ts',
    },
] as const;
