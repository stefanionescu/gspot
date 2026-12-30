import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { MODULE_PACKAGE } from '#tests/config/configurations/language/javascript/base-selectors.ts';

// knip
export const KNIP_CHILD_SCOPE = `
[javascript]
entry_files = ["main.js"]
[[scope]]
path = "child"

configurations = ["javascript", "markdown"]
[scope.javascript]
entry_files = ["main.js"]
`;
export const KNIP_COMPONENT_FILES = {
    'package.json':
        '{"name":"native-project","private":true,"type":"module","workspaces":["child"],"dependencies":{"vue":"3.5.0","svelte":"5.57.0","astro":"7.3.2","@astrojs/mdx":"4.0.0"}}',
    'main.js': 'export const used = 1;\n',
    'native-tests/widget.js': 'export const widget = 1;\n',
    'space name.jsx': 'export const unused = <div />;\n',
    'unused.vue': '<template><div>Unused</div></template>\n',
    'unused.svelte': '<div>Unused</div>\n',
    'unused.astro': `---
const unused = 1;
---
<div />
`,
    'unused.mdx': '# Unused\n',
    'child/package.json': '{"name":"child-project","private":true,"type":"module"}',
    'child/main.js': 'export const child = 1;\n',
    'child/verification/widget.js': 'export const widget = 1;\n',
    'child/unused.jsx': 'export const unused = <div />;\n',
} as const;
export const KNIP_ENTRY_OVERRIDES = `[javascript]
entry_files = ["cli.js"]
[[scope]]
path = "api"

configurations = ["javascript"]
[scope.javascript]
entry_files = ["serve.js"]
[[scope]]
path = "lib"

configurations = ["javascript"]
`;
export const KNIP_ENTRY_PATHS = `
test_files = ["native-tests/**"]
[javascript]
entry_files = ["main.js"]
[[scope]]
path = "child"

configurations = ["javascript"]
test_files = ["verification/**"]
[scope.javascript]
entry_files = ["main.js"]
`;
export const KNIP_POINTER_FILES = {
    'package.json': '{"name":"pointer-project","private":true,"type":"module","workspaces":["child"]}',
    'README.md': '# Link file project\n',
    'child/README.md': '# Child pointer file project\n',
    'main.js': 'export const root = 1;\n',
    'eslint.config.js': 'export default {};\n',
    'child/package.json': '{"name":"child-pointer-project","private":true,"type":"module"}',
    'child/main.js': 'export const child = 1;\n',
    'child/eslint.config.js': 'export default {};\n',
} as const;
export const KNIP_TEST_PATHS = `test_files = ["specifications/**"]
[[scope]]
path = "app"

test_files = ["verification/**"]
[[scope]]
path = "app/deep"

test_files = []
[[scope]]
path = "sibling"

test_files = ["sibling-tests/**"]
`;
export const KNIP_UNUSED_FILES = [
    'child/unused.jsx',
    'space name.jsx',
    'unused.astro',
    'unused.mdx',
    'unused.svelte',
    'unused.vue',
] as const;
export const KNIP_WORKSPACE_FILES = {
    'package.json': '{"private":true,"type":"module","workspaces":["api","web"]}\n',
    'api/package.json': '{"name":"api","private":true}\n',
    'api/serve.js': '',
    'web/package.json': '{"name":"web","private":true}\n',
    'lib/index.js': '',
} as const;

// scope aliases
export const ALIAS_PROJECT = {
    'package.json': '{"imports":{"#app/*":"./src/*","#root/*":"./root/*","#shared/*":"./package/*"}}',
    'tsconfig.json': '{"compilerOptions":{"paths":{"@root/*":["./typed/*"],"#shared/*":["./compiler/*"]}}}',
    'web/package.json': '{"imports":{"#app/*":"./src/*","#shared/*":"./package/*"}}',
    'web/tsconfig.json': '{"compilerOptions":{"paths":{"@web/*":["./typed/*"],"#shared/*":["./compiler/*"]}}}',
} as const;
export const SCOPE_ALIASES = {
    '#app/*': 'src/*',
    '#root/*': 'root/*',
    '@root/*': 'typed/*',
    '#shared/*': 'compiler/*',
} as const;
export const SOURCE_ALIAS_TSCONFIG =
    '{"compilerOptions":{"strict":true,"paths":{"@/*":["./src/*"]}},"include":["src/**/*.ts"]}';

// tsc
const ARGUMENT_TYPE_FINDING = {
    file: 'source.js',
    line: 2,
    column: 28,
    rule: 'TS2345',
} as const;
export const AUTHORED_CACHE = 'Preserve this cache.\n';
export const JSDOC_TYPE_ERROR = '/** @type {string} */\nexport const name = 42;\n';
export const DECLARATION_LIBRARY_SAMPLE = {
    files: {
        'tsconfig.json': '{"compilerOptions":{"allowJs":true,"declaration":true,"emitDeclarationOnly":true}}\n',
        'source.js': JSDOC_TYPE_ERROR,
    },
    findings: [{ file: 'source.js', line: 2, column: 14, rule: 'TS2322' }],
} as const;
export const EXCLUSION_LIBRARY_SAMPLE = {
    tables: `[[ignore]]
paths = ["lib/**", "!lib/keep.js"]
reason = "The library copies an upstream package."
`,
    files: { 'lib/drop.js': 'export const value = missing;\n', 'lib/keep.js': 'export const value = missing;\n' },
    findings: [{ file: 'lib/keep.js' }],
} as const;
export const EXTENSIONLESS_IMPORTS = '[javascript]\nimport_extension = "extensionless"\n';
export const FORMAT_SOURCE =
    '/** @param {string} value */\nexport function format(value) { return value.toUpperCase(); }\n';
export const IMPORTED_AMBIENT_FILES = {
    'base.json':
        '{"compilerOptions":{"strict":true,"types":[],"allowJs":true,"checkJs":true,"noEmit":true,"baseUrl":".","paths":{"shared-api":["types/api.d.ts"]}}}',
    'types/api.d.ts': 'export declare const amount: number;\n',
    'apps/web/jsconfig.json': '{"extends":"../../base.json","files":["src/main.js"]}',
    'apps/web/src/main.js': 'import { amount } from "shared-api"; export const total = amount.toFixed();\n',
    'sibling/bad.js': 'unknownValue();\n',
} as const;
export const JAVASCRIPT_PROJECT_FILES = {
    'package.json': MODULE_PACKAGE,
    [`${GSPOT_PATHS.nodeModules}/@types/private/index.d.ts`]: 'declare const privateValue: number;\n',
} as const;
const JSCONFIG_SCOPE_TABLES = `[[scope]]
path = "app"

configurations = ["javascript"]
`;
const PRIVATE_TYPES_FINDING = {
    file: 'source.js',
    line: 3,
    column: 23,
    rule: 'TS2304',
} as const;
export const JSCONFIG_CASES = [
    {
        name: 'JSX syntax with project-owned element declarations',
        scope: '',
        tables: '',
        files: {
            'source.jsx': 'export const view = <section value="wrong" />;\nexport const secret = privateValue;\n',
            'node_modules/@types/domain/index.d.ts':
                'declare namespace JSX { interface IntrinsicElements { section: { value: number } } }\n',
        },
        sourceFile: 'source.jsx',
        correctedSource: 'export const view = <section value={1} />;\nexport const secret = 1;\n',
        diagnostics: [
            {
                file: 'source.jsx',
                line: 1,
                column: 30,
                rule: 'TS2322',
            },
            { file: 'source.jsx', line: 2, column: 23, rule: 'TS2304' },
        ],
    },
    {
        name: 'extensionless bundled imports with no public ambient type directory',
        scope: '',
        tables: EXTENSIONLESS_IMPORTS,
        files: {
            'source.js': `import { format } from './value';
export const text = format(42);
export const secret = privateValue;
`,
            'value.js': FORMAT_SOURCE,
        },
        sourceFile: 'source.js',
        correctedSource: `import { format } from './value';
export const text = format('42');
export const secret = 1;
`,
        diagnostics: [ARGUMENT_TYPE_FINDING, PRIVATE_TYPES_FINDING],
    },
    {
        name: 'scope TypeScript aliases and custom ambient roots without duplicate TypeScript diagnostics',
        scope: 'app',
        tables: JSCONFIG_SCOPE_TABLES,
        files: {
            'app/tsconfig.json': '{"extends":"../config/compiler.json"}\n',
            'config/compiler.json':
                '{"compilerOptions":{"target":"ES2022","module":"ESNext","moduleResolution":"Bundler","baseUrl":".","paths":{"@scope/*":["../app/*.js"]},"types":["domain"],"typeRoots":["../ambient,types"],"incremental":true,"tsBuildInfoFile":"../app/authored.cache"},"files":["../shared/globals.d.ts"],"include":["../app/*.ts"]}\n',
            'shared/globals.d.ts': 'declare const sharedValue: number;\n',
            'ambient,types/domain/index.d.ts': 'declare const accepted: number;\n',
            'app/source.js': `import { format } from '@scope/value';
export const text = format(42);
export const total = accepted + sharedValue;
export const secret = privateValue;
`,
            'app/value.js': FORMAT_SOURCE,
            'app/other.ts': 'export const duplicate: number = "wrong";\n',
            'app/authored.cache': 'Keep the authored metadata.\n',
        },
        sourceFile: 'app/source.js',
        correctedSource: `import { format } from '@scope/value';
export const text = format('42');
export const total = accepted + sharedValue;
export const secret = 1;
`,
        diagnostics: [
            { ...ARGUMENT_TYPE_FINDING, file: 'app/source.js' },
            { ...PRIVATE_TYPES_FINDING, file: 'app/source.js', line: 4 },
        ],
    },
    {
        name: 'authored JavaScript settings take precedence over TypeScript aliases',
        scope: 'app',
        tables: JSCONFIG_SCOPE_TABLES,
        files: {
            'app/jsconfig.json':
                '{"compilerOptions":{"target":"ES2022","module":"ESNext","moduleResolution":"Bundler","baseUrl":".","paths":{"@scope/*":["values/*.js"]}},"include":["source.js","values/*.js"]}\n',
            'app/tsconfig.json':
                '{"compilerOptions":{"baseUrl":".","paths":{"@scope/*":["ts-owned/*.js"]}},"include":["other.ts"]}\n',
            'app/other.ts': 'export const duplicate: number = "wrong";\n',
            'app/values/value.js': FORMAT_SOURCE,
            'app/ts-owned/value.js': '/** @param {number} value */\nexport function format(value) { return value; }\n',
            'app/source.js': `import { format } from '@scope/value';
export const text = format(42);
export const secret = privateValue;
`,
        },
        sourceFile: 'app/source.js',
        correctedSource: `import { format } from '@scope/value';
export const text = format('42');
export const secret = 1;
`,
        diagnostics: [
            { ...ARGUMENT_TYPE_FINDING, file: 'app/source.js' },
            { ...PRIVATE_TYPES_FINDING, file: 'app/source.js' },
        ],
    },
    {
        name: 'Node imports require explicit suffixes',
        scope: '',
        tables: '',
        files: {
            'source.js': `import { format } from './value';
export const text = format('42');
export const secret = privateValue;
`,
            'value.js': FORMAT_SOURCE,
        },
        sourceFile: 'source.js',
        correctedSource: `import { format } from './value.js';
export const text = format('42');
export const secret = 1;
`,
        diagnostics: [
            {
                file: 'source.js',
                line: 1,
                column: 24,
                rule: 'TS2835',
            },
            PRIVATE_TYPES_FINDING,
        ],
    },
] as const;
