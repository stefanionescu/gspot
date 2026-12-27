import { join } from 'node:path';
import { createPackageRoot } from '#tests/setup/eslint/rule-tester.ts';
import { noDuplicateTestRows } from '#eslint-plugin/rules/testing/no-duplicate-test-rows.ts';

const { root, ruleTester } = createPackageRoot({ jest: { devDependencies: { jest: '30.0.0' } }, plain: {} });
const filename = join(root, 'jest/a.test.ts');

ruleTester.run('no-duplicate-test-rows', noDuplicateTestRows, {
    valid: [
        ...[
            'nextCase(), nextCase()',
            'x, x',
            '{ get a() { return next(); } }, { get a() { return next(); } }',
            '{ [key]: 1 }, { [key]: 1 }',
            '{ ...data }, { ...data }',
            '[1, , 3], [1, , 3]',
            '[next()], [next()]',
        ].map((rows) => ({ code: `test.each([${rows}])("row", run);`, filename })),
        { code: 'test.each([1, 1])("adds %d", () => {});', filename: join(root, 'plain/a.test.ts') },
        { code: 'test.each([1, 2, "1"])("adds %d", () => {});', filename },
        { code: 'test.each([...rows, ...rows])("adds %d", () => {});', filename },
    ],
    invalid: [
        ...[
            '1, (1)',
            '1, /* reason */ 1',
            '1, /*,*/ 1, 2',
            '1, 1 /*]*/, 2',
            '1, 1 /* reason */',
            '[1], [/*keep*/ 1]',
            '1,,1',
        ].map((rows) => ({
            code: `test.each([${rows}])("row", run);`,
            filename,
            output: null,
            errors: [{ messageId: 'duplicate' as const, line: 1 }],
        })),
        {
            code: 'import { run } from "./run";\nit.each([[1], [1], [1], [2],])("row", run);',
            filename,
            output: 'import { run } from "./run";\nit.each([[1], [2],])("row", run);',
            errors: [{ messageId: 'duplicate', line: 2, column: 15 }],
        },
        {
            code: 'test.each([1, 2, 1, 3, 2])("adds %d", () => {});',
            filename,
            output: 'test.each([1, 2, 3])("adds %d", () => {});',
            errors: [
                { messageId: 'duplicate', column: 18 },
                { messageId: 'duplicate', column: 24 },
            ],
        },
        {
            code: 'import { it } from "bun:test";\nit.each([{ a: 1 }, { a: 1 }])("adds", () => {});',
            filename: join(root, 'plain/a.test.ts'),
            output: 'import { it } from "bun:test";\nit.each([{ a: 1 }])("adds", () => {});',
            errors: [{ messageId: 'duplicate', line: 2 }],
        },
        {
            code: 'test.each([1, 2, 1] as const)("adds %d", () => {});',
            filename,
            output: 'test.each([1, 2] as const)("adds %d", () => {});',
            errors: [{ messageId: 'duplicate' }],
        },
    ],
});
