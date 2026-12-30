import { README, LICENSE } from '#tests/config/setup/configurations.ts';
import { STRICT_COMPILER_OPTIONS } from '#tests/config/setup/languages.ts';

// typescript sandbox
export const ARCHITECTURE_SETTINGS = `
[[import_rule]]
name = "types"
paths = ["types/**"]

[[import_rule]]
name = "orders"
paths = ["src/orders/**"]

[[import_rule]]
name = "entry"
paths = ["src/main.ts"]
`;
const DOUBLE_SOURCE = `// A plain JavaScript file that doubles a number.

/**
Doubles a number, and returns an infinite number unchanged.

@param {number} value the operand to multiply
@returns {number} twice the value
*/
export function twice(value) {
    if (Number.isNaN(value)) throw new RangeError('A missing number has no double.');
    return Number.isFinite(value) ? value * 2 : value;
}

/**
A call with the sample value.
*/
export const wrong = twice(3);
`;
const RECEIPT_SOURCE = `// The receipt of one order.
import { orderTotal } from './orders/total.js';
import { twice, wrong } from './orders/double.js';
import { receiptOptions } from './orders/receipt.js';

const formatter = new Intl.NumberFormat('en-US', receiptOptions);
const total = orderTotal([{ price: 2, quantity: 3 }], 'EUR');

/**
The receipt line of the sample order.
*/
export const receipt = formatter.format(total.amount);

/**
Twice the sample result.
*/
export const doubled = twice(wrong);
`;
const TYPESCRIPT_PACKAGE = `{
    "name": "example",
    "version": "1.0.0",
    "private": true,
    "description": "A test TypeScript repository.",
    "type": "module",
    "imports": {
        "#types/*": "./types/*",
        "#entry": "./src/main.ts"
    },
    "packageManager": "bun@1.4.2",
    "engines": {
        "node": ">=22.0.0"
    }
}
`;
export const TYPESCRIPT_SANDBOX = {
    configurations: ['typescript', 'markdown'],
    without: ['markdown'],

    json: {
        'tsconfig.json': {
            compilerOptions: { ...STRICT_COMPILER_OPTIONS, allowJs: true },
            include: ['src', 'types'],
        },
        'jsconfig.json': {
            compilerOptions: { ...STRICT_COMPILER_OPTIONS, checkJs: true, noEmit: true },
            include: ['src/**/*.js'],
        },
    },
    files: {
        'package.json': TYPESCRIPT_PACKAGE,
        '.gitignore': 'node_modules/\n',
        'README.md': README,
        LICENSE,
        'types/orders.ts': `// Type aliases of the orders module.

/**
One line of an order.
*/
export type OrderLine = { price: number; quantity: number };
`,
        'types/totals.ts': `// Type aliases of the totals.

/**
A total with its currency.
*/
export type Total = { amount: number; currency: string };
`,
        'src/orders/total.ts': `// The total of an order.
import type { Total } from '#types/totals.js';
import type { OrderLine } from '#types/orders.js';

/**
Adds up the lines of an order.

@param lines the purchased quantities and unit prices
@param currency the currency of every line
@returns the total price
*/
export function orderTotal(lines: OrderLine[], currency: string): Total {
    let amount = 0;
    for (const line of lines) amount += line.price * line.quantity;
    return { amount, currency };
}
`,
        'src/orders/receipt.ts': `// The receipt currency format.

/**
Formats the euro amounts on receipts.
*/
export const receiptOptions = { style: 'currency', currency: 'EUR' } as const;
`,
        'src/orders/double.js': DOUBLE_SOURCE,
        'src/main.ts': RECEIPT_SOURCE,
    },
} as const;

// check samples
export const LATER_RULE_CASE = {
    check: 'javascript/eslint',
    apply: true,
    settings: `[[import_rule]]
name = "late"
paths = ["src/orders/late.ts"]
`,
    files: {
        'src/orders/late.ts': `// An order module that a later import rule also names.
import { receipt } from '#entry';

/**
The entry receipt with the late label.
*/
export const lateLabel = \`Late: \${receipt}\`;
`,
    },
    expected: { file: 'src/orders/late.ts', rule: 'boundaries/dependencies', line: 2 },
    corrected: {
        files: {
            'src/orders/late.ts': `// A local order label.
const receipt = 'Paid';

/**
The entry receipt with the late label.
*/
export const lateLabel = \`Late: \${receipt}\`;
`,
        },
    },
} as const;
export const REFUSED_IMPORT_CASE = {
    check: 'javascript/eslint',
    files: {
        'src/orders/back.ts': `// An order module that reaches back into the entry.
import { receipt } from '#entry';

/**
The entry receipt with the order label, as the order screen shows it.
*/
export const receiptLabel = \`Order: \${receipt}\`;
`,
    },
    expected: { file: 'src/orders/back.ts', rule: 'boundaries/dependencies', line: 2 },
    corrected: {
        files: {
            'src/orders/back.ts': `// A local order label.
const receipt = 'Paid';

/**
The entry receipt with the order label, as the order screen shows it.
*/
export const receiptLabel = \`Order: \${receipt}\`;
`,
        },
    },
} as const;
export const SAMPLE_CHECKS = [
    'format/prettier',
    'javascript/biome',
    'javascript/eslint',
    'javascript/import-cycles',
    'javascript/knip',
    'javascript/tsc',
    'typescript/tsc',
    'typescript/tsconfig',
] as const;
export const TEST_FILE_RULE_CASE = {
    check: 'javascript/eslint',
    files: {
        'src/orders/tests/label.ts': `// A test helper of the orders that reaches into the entry.
import { receipt } from '#entry';

/**
The receipt line with the order label that the order tests expect.
*/
export const expectedLabel = \`Order: \${receipt}\`;
`,
    },
    expected: { file: 'src/orders/tests/label.ts', rule: 'boundaries/dependencies', line: 2 },
    corrected: {
        files: {
            'src/orders/tests/label.ts': `// A local order label.
const receipt = 'Paid';

/**
The receipt line with the order label that the order tests expect.
*/
export const expectedLabel = \`Order: \${receipt}\`;
`,
        },
    },
} as const;
const UNUSED_SOURCE = `// Nothing imports this.

/**
A value nobody reads.
*/
export const unused = 1;
`;
export const UNUSED_FILE_CASE = {
    check: 'javascript/knip',
    files: {
        'src/orders/unused.ts': UNUSED_SOURCE,
    },
    expected: { file: 'src/orders/unused.ts', message: 'Unused file: src/orders/unused.ts' },
    corrected: {
        files: {
            'src/orders/unused.ts': UNUSED_SOURCE,
            'src/main.ts': `${RECEIPT_SOURCE}
import { unused } from './orders/unused.js';
export const additional = unused;
`,
        },
    },
} as const;

// typescript scopes
const ALIAS_PROJECT = '{"compilerOptions":{"paths":{"@app/*":["./src/*"]}},"include":["src"]}';
export const KEPT_DECLARATION_FILES = [
    'app/ambient.d.ts',
    'app/emitted/generated.ts',
    'app/vendor/dependency.ts',
    '.gspot/node_modules/@types/private/index.d.ts',
] as const;
const PEER_IMPORT_SOURCE = "import { peer } from '@app/peer';\nexport const name = peer;\n";
const PRIVATE_GLOBAL_FINDING = {
    file: 'app/source.ts',
    line: 1,
    column: 22,
    rule: 'TS2304',
    message: "Cannot find name 'privateValue'.",
} as const;
export const STANDALONE_TYPESCRIPT_FILES = {
    'package.json': '{"private":true,"type":"module"}\n',
    'source.ts': 'export const rootValue = 1;\n',
    'app/source.ts': `export const value = privateValue;
export const project = acceptedNumber;
export function select(flag: boolean) { if (flag) return 1; }
`,
    'app/ambient.d.ts': 'export {};\ndeclare global { const acceptedNumber: number; }\n',
    '.gitattributes': 'app/emitted/** linguist-generated\napp/vendor/** linguist-vendored\n',
    'app/emitted/generated.ts': 'This generated input is not TypeScript.\n',
    'app/vendor/dependency.ts': 'This vendored input is not TypeScript.\n',
    '.gspot/node_modules/@types/private/index.d.ts': 'export {};\ndeclare global { const privateValue: number; }\n',
} as const;
export const STANDALONE_TYPESCRIPT_FINDINGS = {
    basic: [PRIVATE_GLOBAL_FINDING],
    all: [
        PRIVATE_GLOBAL_FINDING,
        {
            file: 'app/source.ts',
            line: 3,
            column: 17,
            rule: 'TS7030',
            message: 'Not all code paths return a value.',
        },
    ],
} as const;
export const TYPESCRIPT_ALIAS_FILES = {
    'tsconfig.json': ALIAS_PROJECT,
    'src/main.ts': PEER_IMPORT_SOURCE,
    'src/peer.ts': "export const peer = 'root';\n",
    'app/tsconfig.json': ALIAS_PROJECT,
    'app/src/main.ts': PEER_IMPORT_SOURCE,
    'app/src/peer.ts': "import { name } from './main';\nexport const peer = name;\n",
    'app/src/examples/one.ts': "import { two } from './two';\nexport const one = two;\n",
    'app/src/examples/two.ts': "import { one } from './one';\nexport const two = one;\n",
};
export const TYPESCRIPT_ALIAS_IGNORES = `[[ignore]]
check = "javascript/import-cycles"
paths = ["app/src/examples/**"]
reason = "These examples show a dependency cycle."
`;
export const TYPESCRIPT_SCOPES_SANDBOX = {
    install: false,
    configurations: ['typescript'],
    level: 'all',
    files: { 'package.json': '{"private":true}\n' },
} as const;
