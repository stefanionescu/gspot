import { MODULE_PACKAGE } from '#tests/config/configurations/language/javascript/base-selectors.ts';

const MODULE_TSCONFIG =
    '{"compilerOptions":{"strict":true,"noEmit":true,"target":"ES2022","module":"NodeNext","moduleResolution":"NodeNext","types":[]},"include":["app/**/*.ts","storage/**/*.ts"]}\n';
export const BARE_FOLDER_RULE_FILES = {
    'package.json': MODULE_PACKAGE,
    'tsconfig.json': MODULE_TSCONFIG,
    'app/inner/source.ts': "import { value } from '../../storage/value.js';\nexport const result = value;\n",
    'storage/value.ts': 'export const value = 1;\n',
} as const;
export const BARE_FOLDER_RULE_MESSAGE =
    'Import rule "app" may import only its own files, not ../../storage/value.js from rule "storage". Move the code, move that rule above this one, or list the rules it may import in can_import.';
export const BARE_FOLDER_RULE_TABLES = `[[import_rule]]
name = "storage"
paths = ["storage/**"]

[[import_rule]]
name = "app"
paths = ["app"]
can_import = []

[[import_rule]]
name = "inner"
paths = ["app/inner/**"]
`;
export const QUOTED_RULE_TABLES = BARE_FOLDER_RULE_TABLES.replace('name = "storage"', `name = 'shared "storage"'`);
export const BARE_FOLDER_SETTING_CASES = [
    {
        setting: 'test_files',
        configurations: ['javascript'],
        level: 'all',
        tables: 'test_files = ["tests"]\n',
        files: {
            'package.json': MODULE_PACKAGE,
            'app/source.js': "import { value } from '../tests/value.js';\nconsole.log(value);\n",
            'tests/value.js': 'export const value = 1;\n',
        },
    },
    {
        setting: 'trpc.server_files',
        configurations: ['javascript', 'trpc'],
        level: 'basic',
        tables: '[trpc]\nserver_files = ["server"]\n',
        files: {
            'package.json': MODULE_PACKAGE,
            'app/source.js': "import { router } from '../server/router.js';\nconsole.log(router);\n",
            'server/router.js': 'export const router = {};\n',
        },
    },
] as const;
export const COMPONENT_IMPORT_CASES = [
    {
        configuration: 'vue',
        file: 'Card.vue',
        opening: '<script lang="ts">',
        closing: '</script><template><p>{{ result }}</p></template>',
    },
    {
        configuration: 'svelte',
        file: 'Card.svelte',
        opening: '<script lang="ts">',
        closing: '</script><p>{result}</p>',
    },
    { configuration: 'astro', file: 'Card.astro', opening: '---', closing: '---\n<p>{result}</p>' },
] as const;
export const IMPORT_RULE_CASES = [
    { level: 'basic', declarations: 'none' },
    { level: 'basic', declarations: 'root' },
    { level: 'basic', declarations: 'scoped' },
    { level: 'all', declarations: 'none' },
] as const;
export const IMPORT_RULE_FILES = {
    'package.json': MODULE_PACKAGE,
    'tsconfig.json': MODULE_TSCONFIG,
    'apps/api/tsconfig.json': MODULE_TSCONFIG,
    'app/source.ts': "import { value } from '../storage/value.js';\nexport const result = value;\n",
    'storage/value.ts': 'export const value = 1;\n',
    'app/value.ts': 'export const value = 2;\n',
    'apps/api/app/source.ts': "import { value } from '../storage/value.js';\nexport const result = value;\n",
    'apps/api/storage/value.ts': 'export const value = 1;\n',
    'apps/api/app/value.ts': 'export const value = 2;\n',
} as const;
export const IMPORT_RULE_TABLES = {
    none: `[[scope]]
path = "apps/api"
configurations = [ "typescript" ]
`,
    root: `[[import_rule]]
name = "app"
paths = [ "app/**" ]

[[import_rule]]
name = "storage"
paths = [ "storage/**" ]

[[scope]]
path = "apps/api"
configurations = [ "typescript" ]
`,
    scoped: `[[scope]]
path = "apps/api"
configurations = [ "typescript" ]

[[import_rule]]
name = "app"
paths = [ "apps/api/app/**" ]

[[import_rule]]
name = "storage"
paths = [ "apps/api/storage/**" ]
`,
} as const;
export const OUTSIDE_TEST_FILES = {
    'package.json': MODULE_PACKAGE,
    'app/source.js': "import { tested } from './value.test.js';\nconsole.log(tested);\n",
    'app/value.test.js': 'export const tested = 1;\n',
    'storage/value.js': 'export const value = 1;\n',
    'tests/source.js': `import { tested } from '../app/value.test.js';
import { value } from '../storage/value.js';
console.log(tested + value);
`,
} as const;
export const OUTSIDE_TEST_TABLES = `[[import_rule]]
name = "app"
paths = ["app/**"]

[[import_rule]]
name = "storage"
paths = ["storage/**"]
`;
export const OUTSIDE_TEST_TRPC_TABLES = `${OUTSIDE_TEST_TABLES}
[trpc]
server_files = ["server/**"]
`;
export const REFUSED_IMPORT_SAMPLE = {
    tables: `[trpc]
server_files = ["storage/**"]

[[import_rule]]
name = "{{core}}"
paths = [ "core/**" ]

[[import_rule]]
name = "util"
paths = [ "util/**" ]

${IMPORT_RULE_TABLES.root}`,
    texts: ['rule "app"', 'its own files, "{{core}}", and "util", not', 'from rule "storage"'],
} as const;
export const STYLESHEET_IMPORT_CASES = [
    {
        name: 'css-owned-below',
        glob: '**',
        findings: [{ file: 'app/source.ts', rule: 'boundaries/dependencies', line: 1 }],
    },
    { name: 'css-code-globs', glob: '**/*.ts', findings: [] },
] as const;
export const TEST_FILE_MESSAGE =
    'Only a test file may import ./value.test.js, which is a test file. Move the code that both need out of the test file.';
export const TEST_IMPORT_CASES = [
    { folder: 'src', source: "import { value } from '../tests/value.js';", rejected: true },
    { folder: 'src', source: "import type { Value } from '../tests/value.js';", rejected: true },
    { folder: 'src', source: "import { value } from '../other/value.test.js';", rejected: true },
    { folder: 'tests', source: "import { value } from '../src/value.js';", rejected: false },
] as const;
export const TEST_IMPORT_RULE_FILES = {
    'app/source.js': "import { value } from '../storage/value.js';\nconsole.log(value);\n",
    'app/qa/check.js': "import { value } from '../../storage/value.js';\nconsole.log(value);\n",
    'app/verification/check.js': "import { value } from '../../storage/value.js';\nconsole.log(value);\n",
    'app/example.test.js': "import { value } from '../storage/value.js';\nconsole.log(value);\n",
    'apps/api/app/source.js': "import { value } from '../storage/value.js';\nconsole.log(value);\n",
    'apps/api/app/verification/check.js': "import { value } from '../../storage/value.js';\nconsole.log(value);\n",
    'apps/api/app/example.spec.js': "import { value } from '../storage/value.js';\nconsole.log(value);\n",
} as const;
export const TEST_IMPORT_RULE_FINDINGS = [
    { file: 'app/example.test.js', rule: 'boundaries/dependencies', line: 1 },
    { file: 'app/qa/check.js', rule: 'boundaries/dependencies', line: 1 },
    { file: 'app/source.js', rule: 'boundaries/dependencies', line: 1 },
    { file: 'app/verification/check.js', rule: 'boundaries/dependencies', line: 1 },
    { file: 'apps/api/app/example.spec.js', rule: 'boundaries/dependencies', line: 1 },
    { file: 'apps/api/app/source.js', rule: 'boundaries/dependencies', line: 1 },
    { file: 'apps/api/app/verification/check.js', rule: 'boundaries/dependencies', line: 1 },
] as const;
export const TEST_IMPORT_RULE_TABLES = `test_files = ["app/qa/**"]

[[import_rule]]
name = "app"
paths = ["app/**"]

[[import_rule]]
name = "storage"
paths = ["storage/**"]

[[import_rule]]
name = "api-app"
paths = ["apps/api/app/**"]

[[import_rule]]
name = "api-storage"
paths = ["apps/api/storage/**"]

[[scope]]
path = "apps/api"
configurations = ["javascript"]
test_files = ["app/verification/**", "app/qa/**"]
`;
export const TEST_IMPORT_TSCONFIG =
    '{"compilerOptions":{"strict":true,"noEmit":true,"target":"ES2022","module":"NodeNext","moduleResolution":"NodeNext","baseUrl":".","paths":{"@/*":["./*"]},"types":[]},"include":["**/*.ts"]}';
export const TRPC_FAILURES = {
    'form-value.js': 1,
    'client/blocked.ts': 1,
    'client/check.test.ts': 1,
    'client/storage.test.ts': 1,
    'app/child/client.ts': 1,
    'flat/client.ts': 1,
} as const;
export const TRPC_IMPORTS = [
    { source: 'import { router } from "./private/router.js";', line: 2 },
    {
        source: `import {
 router
} from "./private/router.js";`,
        line: 4,
    },
    { source: 'export { router } from "./private/router.js";', line: 2 },
    { source: 'const router = require("./private/router.js");', line: 2 },
    { source: 'const router = import("./private/router.js");', line: 2 },
    { source: 'import { router } from "#private/router";', line: 2 },
    { source: 'import { router } from "@private/router";', line: 2 },
    { source: 'import { type router as Router, router } from "./private/router.js";', line: 2 },
    { source: 'import router from "./private/router.js";', line: 2 },
    { source: 'import * as router from "./private/router.js";', line: 2 },
    { source: 'import "./private/router.js";', line: 2 },
    { source: 'export { type router as Router, router } from "./private/router.js";', line: 2 },
    { source: 'export * from "./private/router.js";', line: 2 },
] as const;
export const TRPC_MODULES = `[trpc]
server_files = ["private/**", "app/api/trpc/**", "app/private/**", "app/child/private/**", "flat/router.ts"]

[[import_rule]]
name = "server"
paths = ["private/**", "app/api/trpc/**", "app/private/**", "app/child/private/**", "flat/router.ts"]
[[import_rule]]
name = "client"
paths = ["client/**"]
[[import_rule]]
name = "storage"
paths = ["storage/**"]
`;
export const TRPC_SERVER_CASES = [
    {
        level: 'basic',
        messages: [
            'Import only types from ../server/check.test.js, which trpc.server_files lists as a server file. Write import type, or move the code that needs the value into a server file.',
        ],
    },
    {
        level: 'all',
        messages: [
            'Only a test file may import ../server/check.test.js, which is a test file. Move the code that both need out of the test file.',
        ],
    },
] as const;
export const TRPC_SERVER_FILES = {
    'tsconfig.json': '{"include":["**/*.ts"]}',
    'package.json': MODULE_PACKAGE,
    'server/router.ts': "import { value } from '../storage/value.js';\nexport const router = value;\n",
    'server/handler.ts': "import { router } from './router.js';\nexport const handler = router;\n",
    'server/check.test.ts': "import { value } from '../storage/value.js';\nexport const checked = value;\n",
    'api/server/route.ts': "import { router } from '../../server/router.js';\nexport const route = router;\n",
    'storage/value.ts': 'export const value = 1;\n',
    'storage/types.ts': "import type { router } from '../server/router.js';\nexport type Router = typeof router;\n",
    'storage/use.ts': "import { checked } from '../server/check.test.js';\nexport const used = checked;\n",
} as const;
export const TRPC_SERVER_FINDINGS = [{ file: 'storage/use.ts', rule: 'boundaries/dependencies', line: 1 }] as const;
export const TRPC_SERVER_MESSAGE =
    'Import only types from ./private/router.js, which trpc.server_files lists as a server file. Write import type, or move the code that needs the value into a server file.';
export const TRPC_SERVER_TABLES = `[trpc]
server_files = ["server/**", "api/server/**"]

[[import_rule]]
name = "storage"
paths = ["storage/**"]

[[import_rule]]
name = "api"
paths = ["api/**"]
`;
export const TRPC_TYPES = `import type { router } from "./private/router.js";
import { type router as Router } from "./private/router.js";
export type { router as RouterExport } from "./private/router.js";
export { type router as SpecifierExport } from "./private/router.js";
export type * from "./private/router.js";
`;
export const TRPC_FILES = {
    'tsconfig.json':
        '{"compilerOptions":{"allowJs":true,"paths":{"@private/*":["./private/*"]}},"include":["**/*.ts"]}',
    'package.json': '{"name":"routers","private":true,"type":"module","imports":{"#private/*":"./private/*.ts"}}',
    'private/router.ts': 'export const router = {};\n',
    'public/value.ts': 'export const value = 1;\n',
    'public.ts': 'import { value } from "./public/value.js";\n',
    'form-value.js': 'import { router } from "./private/router.js";\n',
    'flat/router.ts': 'export const router = {};\n',
    'flat/client.ts': 'import { router } from "./router.js";\n',
    'comment.ts': '// import { router } from "./private/router.js";\nexport const title = "Public";\n',
    'app/api/trpc/route.ts': 'import { router } from "../../../private/router.js";\nexport const handler = router;\n',
    'client/blocked.ts': 'import { value } from "../storage/value.js";\n',
    'storage/value.ts': 'export const value = 1;\n',
    'client/check.test.ts': 'import { router } from "../private/router.js";\n',
    'client/storage.test.ts': 'import { value } from "../storage/value.js";\n',
    'app/private/router.ts': 'export const router = {};\n',
    'app/client.ts': TRPC_TYPES,
    'app/child/private/router.ts': 'export const router = {};\n',
    'app/child/client.ts': 'import { router } from "./private/router.js";\n',
} as const;
