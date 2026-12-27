import { join } from 'node:path';
import { createPackageRoot } from '#tests/setup/eslint/rule-tester.ts';
import { noEmptyTestTable } from '#eslint-plugin/rules/testing/no-empty-test-table.ts';

const { root, ruleTester } = createPackageRoot({ jest: { devDependencies: { jest: '30.0.0' } }, plain: {} });
const filename = join(root, 'jest/a.test.ts');

ruleTester.run('no-empty-test-table', noEmptyTestTable, {
    valid: [
        { code: 'const rows = []; fill(rows); test.each(rows)("x", run);', filename },
        { code: 'const rows = []; rows.length = 2; test.each(rows)("x", run);', filename },
        { code: 'const rows = []; rows[0] = 2; test.each(rows)("x", run);', filename },
        { code: 'const rows = []; rows.push(1); test.each(rows)("x", run);', filename },
        { code: 'const rows = []; rows.length++; test.each(rows)("x", run);', filename },
        { code: 'const rows = []; const alias = rows; alias.push(1); test.each(rows)("x", run);', filename },
        { code: 'test.each([])("adds %d", () => {});', filename: join(root, 'plain/a.test.ts') },
        { code: 'test.each([1])("adds %d", () => {});', filename },
        { code: 'const rows = [];\nrows.push(1);\ntest.each(rows)("adds %d", () => {});', filename },
        { code: 'test.skip.each([])("adds %d", () => {});', filename },
        { code: 'other.each([])("adds %d", () => {});', filename },
    ],
    invalid: [
        {
            code: 'import { run } from "./run";\ntest.each([])("x", run);',
            filename,
            errors: [{ messageId: 'empty', line: 2, column: 11 }],
        },
        {
            code: 'import { describe } from "bun:test";\nconst rows = [];\nlog(rows.length);\ndescribe.each(rows)("x", run);',
            filename: join(root, 'plain/a.test.ts'),
            errors: [{ messageId: 'empty', line: 4, column: 15 }],
        },
        {
            code: 'const rows = [];\nconst size = rows.length;\ntest.each(rows)("x", () => {});',
            filename,
            errors: [{ messageId: 'empty', line: 3, column: 11 }],
        },
        { code: 'test.each([])("adds %d", () => {});', filename, errors: [{ messageId: 'empty', column: 11 }] },
        {
            code: 'const rows: number[] = [];\nit.only.each(rows)("adds %d", () => {});',
            filename,
            errors: [{ messageId: 'empty', line: 2 }],
        },
        {
            code: 'import { describe } from "vitest";\nfunction run() {}\ndescribe.each([] as const)("cart %s", run);',
            filename: join(root, 'plain/a.test.ts'),
            errors: [{ messageId: 'empty', line: 3 }],
        },
    ],
});
