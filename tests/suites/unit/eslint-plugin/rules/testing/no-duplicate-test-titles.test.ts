import { join } from 'node:path';
import { createPackageRoot } from '#tests/setup/eslint/rule-tester.ts';
import { noDuplicateTestTitles } from '#eslint-plugin/rules/testing/no-duplicate-test-titles.ts';

const { root, ruleTester } = createPackageRoot({ mocha: { devDependencies: { mocha: '11.0.0' } }, plain: {} });
const filename = join(root, 'mocha/a.test.ts');

ruleTester.run('no-duplicate-test-titles', noDuplicateTestTitles, {
    valid: [
        { code: 'it[mode]("adds", () => {}); it[mode]("adds", () => {});', filename },
        { code: 'it("adds", () => {}); it("adds", () => {});', filename: join(root, 'plain/a.test.ts') },
        {
            code: 'describe("a", () => { it("adds", () => {}); }); describe("b", () => { it("adds", () => {}); });',
            filename,
        },
        { code: 'it("adds", () => {}); it("removes", () => {});', filename },
        { code: 'describe.skip("a", () => { it("adds", () => {}); it("adds", () => {}); });', filename },
        { code: 'it(`adds ${first}`, () => {}); it(`adds ${second}`, () => {});', filename },
        {
            code: 'describe("cart", () => { describe("a", () => { it("adds", () => {}); }); describe("b", () => { it("adds", () => {}); }); });',
            filename,
        },
        {
            code: 'function cases() { it("adds", () => {}); cases(); }\ndescribe("cart", () => { cases(); });',
            filename,
        },
        { code: 'it("adds"); it("adds");', filename, name: 'no callback' },
    ],
    invalid: [
        ...[
            {
                name: 'destructured Vitest import without a declared require',
                code: 'const { it } = require("vitest");\nit("adds", () => {}); it("adds", () => {});',
            },
            {
                name: 'Vitest property access without a declared require',
                code: 'const it = require("vitest").it;\nit("adds", () => {}); it("adds", () => {});',
            },
            {
                name: 'Node test import without a declared require',
                code: 'const test = require("node:test");\ntest("adds", () => {}); test("adds", () => {});',
            },
        ].map((sample) => ({
            ...sample,
            filename: join(root, 'plain/a.test.ts'),
            errors: [{ messageId: 'duplicate' as const, line: 2 }],
        })),
        {
            name: 'duplicate Vitest titles with require declared as a global',
            code: 'const { it } = require("vitest");\nit("adds", () => {}); it("adds", () => {});',
            filename: join(root, 'plain/a.test.ts'),
            languageOptions: { globals: { require: 'readonly' } },
            errors: [{ messageId: 'duplicate', line: 2 }],
        },
        {
            code: 'it("adds", () => {}); it("adds", () => {}); it("adds", () => {});',
            filename,
            errors: [
                { messageId: 'duplicate', column: 26 },
                { messageId: 'duplicate', column: 48 },
            ],
        },
        {
            code: 'describe("cart", () => { test(`adds`, () => {}); test.only("adds", () => {}); });',
            filename,
            errors: [{ messageId: 'duplicate' }],
        },
        {
            code: 'function cases() { it("adds", () => {}); }\ndescribe("cart", () => { it("adds", () => {}); cases(); });',
            filename,
            errors: [{ messageId: 'duplicate', line: 1 }],
        },
        {
            code: 'import { "test" as check } from "vitest";\ncheck("a", () => {});\ncheck("a", () => {});',
            errors: [{ messageId: 'duplicate' }],
        },
        {
            code: 'import { test, describe } from "vitest";\nfunction cases() { describe("x", () => { test("a", () => {}); test("a", () => {}); }); }\ndescribe("y", () => { cases(); });',
            errors: [{ messageId: 'duplicate' }],
        },
        {
            code: 'import { test, describe } from "vitest";\nfunction cases() { run(test("a", () => {}), test("a", () => {})); }\ndescribe("y", () => { cases(); });',
            errors: [{ messageId: 'duplicate' }],
        },
    ],
});
