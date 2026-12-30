import { MODULE_PACKAGE } from '#tests/config/configurations/language/javascript/base-selectors.ts';

// extensionless scripts
export const EXTENSIONLESS_SCRIPT_CASES = [
    {
        file: 'scripts/syntax',
        source: '#!/usr/bin/env node\nconst =;\n',
        corrected: '#!/usr/bin/env node\nconsole.log(process.cwd());\n',
        everyLevel: [{ ruleId: null, line: 2 }],
    },
    {
        file: 'scripts/globals',
        source: '#!/usr/bin/env node\nconsole.log(document.title);\n',
        corrected: '#!/usr/bin/env node\nconsole.log(process.cwd());\n',
        everyLevel: [{ ruleId: 'no-undef', line: 2 }],
    },
    {
        file: 'scripts/typed',
        source: '#!/usr/bin/env bun\nconst title: string = document.title;\n',
        corrected: '#!/usr/bin/env bun\nconst title: string = process.cwd();\n',
        everyLevel: [{ ruleId: 'no-undef', line: 2 }],
    },
    {
        file: 'child/scripts/engine',
        source: '#!/usr/bin/env node\nconsole.log(Object.groupBy([1], String));\n',
        corrected: '#!/usr/bin/env node\nconsole.log(Object.fromEntries([["group", [1]]]));\n',
        everyLevel: [{ ruleId: 'n/no-unsupported-features/es-builtins', line: 2 }],
    },
    {
        file: 'scripts/structural',
        source: `#!/usr/bin/env node
function value() { console.log("ready"); return process.cwd(); }
console.log(value());
`,
        corrected: `#!/usr/bin/env node
console.log("ready");
console.log(process.cwd());
`,
        everyLevel: [],
        all: [{ ruleId: 'gspot/no-trivial-functions', line: 2 }],
    },
    {
        file: 'child/scripts/structural',
        source: `#!/usr/bin/env node
function value() { console.log("ready"); return process.cwd(); }
console.log(value());
`,
        corrected: `#!/usr/bin/env node
function value() { console.log("ready"); return process.cwd(); }
console.log(value());
`,
        everyLevel: [],
    },
    {
        file: 'scripts/parameters',
        source: '#!/usr/bin/env node\nexport function sum(first, second, third) { const partial = first + second; const total = partial + third; console.log(total); return total; }\n',
        corrected:
            '#!/usr/bin/env node\nexport function sum(first, second) { const partial = first + second; const total = partial * 2; console.log(total); return total; }\n',
        everyLevel: [],
        all: [{ ruleId: 'max-params', line: 2 }],
    },
    {
        file: 'scripts/imports',
        source: `#!/usr/bin/env node
import { value } from "../source";
console.log(value);
`,
        corrected: `#!/usr/bin/env node
import { value } from "../source.js";
console.log(value);
`,
        everyLevel: [{ ruleId: 'n/file-extension-in-import', line: 2 }],
    },
] as const;
export const EXTENSIONLESS_SCRIPT_RULES = [
    'no-undef',
    'max-params',
    'gspot/no-trivial-functions',
    'n/no-unsupported-features/es-builtins',
    'n/file-extension-in-import',
] as const;

// file selection
export const EXTGLOB_ESLINT_IGNORE_TABLES = `[[ignore]]
check = "javascript/eslint"
paths = ["!(generated)/**"]
reason = "Only the generated folder holds code that ESLint reads."
`;
export const NESTED_ESLINT_FILES = {
    'package.json': MODULE_PACKAGE,
    'app/package.json':
        '{"name":"nested-app","version":"0.0.0-test","type":"module","devDependencies":{"zod":"0.0.0-test"}}\n',
    'app/spec/read.js': `import { z } from "zod";
export function read(value) { return z.string().parse(value); }
console.log("test");
`,
    'app/scripts/build.js': 'console.log("script");\nprocess.exit(0);\n',
    'app/.mise/tasks/build.js': 'console.log("task");\nprocess.exit(0);\n',
    'app/source.js': 'console.log("source");\nprocess.exit(0);\n',
} as const;
export const NESTED_ESLINT_PATHS = [
    'app/spec/read.js',
    'app/scripts/build.js',
    'app/.mise/tasks/build.js',
    'app/source.js',
] as const;
export const NESTED_ESLINT_RULES = [
    'n/no-unpublished-import',
    'n/no-process-exit',
    'unicorn/no-process-exit',
    'no-console',
] as const;
export const UNLINTED_FILES = [
    'scripts/runo',
    'scripts/runone',
    'scripts/plain',
    'scripts/python',
    'emitted/run',
    'vendor/run',
] as const;
export const WILDCARD_ESLINT_FILES = {
    'package.json': MODULE_PACKAGE,
    'app/read.js': 'console.log("test");\n',
    'app/build.js': 'console.log("script");\n',
    'sibling/read.js': 'console.log("source");\n',
    'sibling/build.js': 'console.log("source");\n',
} as const;

// node scripts
export const NODE_SCRIPT_CASES = [
    {
        file: 'scripts/run[one]',
        everyLevel: [{ ruleId: 'no-unused-vars', line: 2 }],
    },
    {
        file: 'scripts/run{one,two}',
        everyLevel: [{ ruleId: 'no-unused-vars', line: 2 }],
    },
    {
        file: 'scripts/run.task',
        everyLevel: [{ ruleId: 'no-unused-vars', line: 2 }],
    },
    {
        file: 'child/scripts/run',
        everyLevel: [{ ruleId: 'no-unused-vars', line: 2 }],
    },
    {
        file: 'scripts/run.ts',
        everyLevel: [{ ruleId: '@typescript-eslint/no-unused-vars', line: 2 }],
    },
    {
        file: 'scripts/typed.ts',
        everyLevel: [{ ruleId: '@typescript-eslint/no-unused-vars', line: 1 }],
    },
    {
        file: 'scripts/run.js',
        everyLevel: [{ ruleId: 'no-unused-vars', line: 1 }],
    },
    {
        file: 'build.config.ts',
        everyLevel: [{ ruleId: '@typescript-eslint/no-unused-vars', line: 1 }],
    },
    {
        file: 'src/source.ts',
        everyLevel: [{ ruleId: '@typescript-eslint/no-unused-vars', line: 1 }],
        all: [
            { ruleId: 'n/no-process-exit', line: 3 },
            { ruleId: 'no-console', line: 2 },
        ],
    },
] as const;
const NODE_SCRIPT_SOURCE = `#!/usr/bin/env node
const unused = 1;
console.log(process.cwd());
process.exit(0);
`;
const TYPED_NODE_SCRIPT = `const unused: number = 1;
console.log("result");
process.exit(0);
`;
export const NODE_SCRIPT_FILES = {
    '.gitattributes': 'emitted/** linguist-generated\nvendor/** linguist-vendored\n',
    'package.json': '{"private":true,"type":"module","engines":{"node":">=22.0.0"}}',
    'child/package.json': '{"private":true,"type":"module","engines":{"node":">=18.0.0"}}',
    'tsconfig.json': '{"compilerOptions":{"strict":true},"include":["scripts/*.ts","build.config.ts","src/*.ts"]}',
    'scripts/run[one]': NODE_SCRIPT_SOURCE,
    'scripts/run{one,two}': NODE_SCRIPT_SOURCE,
    'scripts/run.task': NODE_SCRIPT_SOURCE,
    'child/scripts/run': NODE_SCRIPT_SOURCE,
    'scripts/typed.ts': TYPED_NODE_SCRIPT,
    'scripts/run.js': `const unused = 1;
console.log("result");
process.exit(0);
`,
    'build.config.ts': TYPED_NODE_SCRIPT,
    'src/source.ts': TYPED_NODE_SCRIPT,
    'scripts/run.ts': `#!/usr/bin/env node
const unused: number = 1;
console.log(process.cwd());
process.exit(0);
`,
    'scripts/runo': '#!/usr/bin/env bash\necho ready\n',
    'scripts/runone': '#!/usr/bin/env bash\necho ready\n',
    'scripts/plain': 'const unused = 1;\n',
    'scripts/python': '#!/usr/bin/env python3\nprint("ready")\n',
    'emitted/run': NODE_SCRIPT_SOURCE,
    'vendor/run': NODE_SCRIPT_SOURCE,
} as const;
export const NODE_SCRIPT_RULES = [
    'no-unused-vars',
    '@typescript-eslint/no-unused-vars',
    'n/no-process-exit',
    'unicorn/no-process-exit',
    'no-console',
] as const;
export const NODE_SCRIPT_TABLES = `[javascript]
script_files = { value = ["scripts/**", "child/scripts/**", "build.config.ts"], reason = "This test sets the allowed locations explicitly." }

[limits.javascript]
trivial_function_statements = 3
max_function_parameters = 2

[limits.typescript]
max_function_parameters = 5

[[scope]]
path = "child"
configurations = ["javascript"]

[scope.limits.javascript]
trivial_function_statements = { value = 1, reason = "The child exercises the scoped structural limit." }
`;
