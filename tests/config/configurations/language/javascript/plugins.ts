import { MODULE_PACKAGE } from '#tests/config/configurations/language/javascript/base-selectors.ts';

// imports
export const FORWARDED_VALUE_SOURCE = 'import { value } from "./value.js";\nexport { value };\n';
export const HOST_MODULE = '../../scripts/app.js';
export const IMPORT_CASES = [
    ['relative missing', 'import { value } from "./owner";\n', 'n/file-extension-in-import', 1],
    ['relative emitted suffix', 'import { value } from "./owner.js";\n', 'n/file-extension-in-import', 0],
    ['hash alias missing', 'import { value } from "#lib/owner";\n', 'gspot/restricted-syntax', 1],
    ['exact hash alias', 'import { value } from "#owner";\n', 'gspot/restricted-syntax', 0],
    ['at alias missing', 'import { value } from "@/owner";\n', 'gspot/restricted-syntax', 1],
    ['private alias suffix', 'import { value } from "@/private/owner.js";\n', 'gspot/restricted-syntax', 0],
    ['alias dynamic import', 'const owner = await import("#lib/owner");\n', 'gspot/restricted-syntax', 1],
] as const;
export const IMPORT_FILES = {
    'package.json': '{"private":true,"type":"module","imports":{"#owner":"./src/owner.ts","#lib/*":"./src/*"}}\n',
    'tsconfig.json':
        '{"compilerOptions":{"strict":true,"noEmit":true,"module":"ESNext","moduleResolution":"Bundler","baseUrl":".","paths":{"@/*":["src/*"]}},"include":["src/**/*.ts","app/src/**/*.ts"]}\n',
    'src/source.ts': 'export const source = 1;\n',
    'src/owner.ts': 'export const value = 1;\n',
    'src/private/owner.ts': 'export const value = 1;\n',
    'src/index.ts': 'export const source = 1;\n',
    'app/src/source.ts': 'export const source = 1;\n',
    'app/src/owner.ts': 'export const value = 1;\n',
    'app/src/index.ts': 'export const source = 1;\n',
} as const;
export const IMPORT_STYLE_CASES = [
    {
        name: 'a tsconfig that imports .ts files by name',
        files: {
            'package.json': '{"private":true,"type":"module"}',
            'tsconfig.json': '{"compilerOptions":{"allowImportingTsExtensions":true,"noEmit":true}}',
            'src/entry.ts': 'export const value = 1;\n',
        },
        expected: 'ts',
    },
    {
        name: 'an esbuild bundle',
        files: {
            'package.json': '{"private":true,"type":"module","devDependencies":{"esbuild":"0.25.0"}}',
            'src/entry.ts': 'export const value = 1;\n',
        },
        expected: 'extensionless',
    },
    {
        name: 'a Node.js package',
        files: {
            'package.json': '{"private":true,"type":"module"}',
            'tsconfig.json': '{"compilerOptions":{"module":"NodeNext","moduleResolution":"NodeNext"}}',
            'src/entry.ts': 'export const value = 1;\n',
        },
        expected: undefined,
    },
] as const;
export const SUFFIXED_NODE_SCRIPT = 'import { library } from "./library.mjs";\nexport { library };\n';
export const VALUE_TYPE_SOURCE = 'export const value = 1;\nexport type Value = number;\n';

// jsdoc
export const JSDOC_PARAMETERS = `/**
Count the characters of the input text.
*/
export function measure(value: string): number {
    return value.length;
}

/**
Count the words of the input text.

@param text the input, split at each space.
*/
export function count(value: string): number {
    return value.split(' ').length;
}

/**
Wait for the host.

@param timeout the limit, in seconds.
*/
export function wait(host: string, timeout: number): string {
    return \`\${host}:\${timeout}\`;
}

/**
Fetch a page.

@param options what to fetch.
@param options.timeout the limit, in seconds.
*/
export function fetchPage({ url, timeout }: { url: string; timeout: number }): string {
    return \`\${url}:\${timeout}\`;
}
`;
export const ROOT_PARAMETERS = `/**
 * Join a path to the folder.
 * @param root the folder to start from.
 * @param path the path inside it.
 * @returns both, joined with a slash.
 */
export function joinPath(root, path) { return \`\${root}/\${path}\`; }

/**
 * Read the name from the options.
 * @param root0 what to read from.
 * @param root0.name the value to give back.
 * @returns the value of that field.
 */
export function readName({ name }) { return name; }
`;
export const TYPED_JSDOC = `/**
 * Measure the input.
 * @param {string} value The input text.
 * @returns {number} The input length.
 */
`;
export const UNTYPED_JSDOC = `/**
 * Measure the input.
 * @param value The input text.
 * @returns {number} The input length.
 */
`;

// local plugins
export const LOCAL_PLUGIN = `export default {
    rules: {
        'no-forbidden': {
            meta: { type: 'problem', schema: [] },
            create(context) {
                return {
                    Identifier(node) {
                        if (node.name === 'forbidden') context.report({ node, message: 'Use the current API.' });
                    },
                };
            },
        },
    },
};
`;
export const CONFLICTING_LOCAL_PLUGIN_FILES = {
    'package.json': MODULE_PACKAGE,
    'first/package.json': MODULE_PACKAGE,
    'second/package.json': MODULE_PACKAGE,
    'first/tools/lint/first.mjs': LOCAL_PLUGIN,
    'second/tools/lint/second.mjs': LOCAL_PLUGIN,
};
export const CONFLICTING_LOCAL_PLUGIN_TABLES = `[[scope]]
path = "first"
configurations = ["javascript"]
[[scope.tools.eslint.plugins]]
name = "local"
path = "tools/lint/first.mjs"
rules = { "no-forbidden" = [] }
[[scope]]
path = "second"
configurations = ["javascript"]
[[scope.tools.eslint.plugins]]
name = "local"
path = "tools/lint/second.mjs"
rules = { "no-forbidden" = [] }
`;
export const SCOPE_PLUGIN_FILES = {
    '.gitignore': 'node_modules/\n',
    'package.json': MODULE_PACKAGE,
    'tools/lint/plugin.mjs': LOCAL_PLUGIN,
    'source.js': 'export const forbidden = 1;\n',
    'outside/source.js': 'export const forbidden = 1;\n',
    'app/package.json': MODULE_PACKAGE,
    'app/tools/lint/plugin.mjs': LOCAL_PLUGIN,
    'app/source.js': 'export const forbidden = 1;\n',
    'app/nested/package.json': MODULE_PACKAGE,
    'app/nested/source.js': 'export const forbidden = 1;\n',
};
export const SCOPE_PLUGIN_FINDINGS = [
    { file: 'app/nested/source.js', rule: 'local/no-forbidden', line: 1 },
    { file: 'app/nested/source.js', rule: 'scoped/no-forbidden', line: 1 },
    { file: 'app/source.js', rule: 'local/no-forbidden', line: 1 },
    { file: 'app/source.js', rule: 'scoped/no-forbidden', line: 1 },
    { file: 'outside/source.js', rule: 'local/no-forbidden', line: 1 },
    { file: 'source.js', rule: 'local/no-forbidden', line: 1 },
];
export const SCOPE_PLUGIN_TABLES = `[[tools.eslint.plugins]]
name = "local"
path = "tools/lint/plugin.mjs"
rules = { "no-forbidden" = [] }

[[scope]]
path = "app"
configurations = ["javascript"]
[[scope.tools.eslint.plugins]]
name = "scoped"
path = "tools/lint/plugin.mjs"
rules = { "no-forbidden" = [] }
[[scope]]
path = "app/nested"
configurations = ["javascript"]
`;

// trivial rules
export const INDEX_ONLY_REEXPORTS = '{ value = "index-only", reason = "The package exports its public index files." }';
export const LEVEL_REEXPORT_CASES = [
    ['basic', 'none'],
    ['all', 'none'],
    ['all', 'index-only'],
] as const;
export const REEXPORT_CASES = [
    ['export * from "./owner.js";\n', 1],
    ['export { value } from "./owner.js";\n', 1],
    ['const value = 1; export { value };\n', 0],
] as const;
