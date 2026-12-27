import { join } from 'node:path';
import { createPackageRoot } from '#tests/setup/eslint/rule-tester.ts';
import { noMisplacedAssertions } from '#eslint-plugin/rules/assertions/no-misplaced-assertions.ts';

const { root, ruleTester } = createPackageRoot({
    jest: { devDependencies: { jest: '30.0.0' } },
    vitest: { devDependencies: { vitest: '4.0.0' } },
});

ruleTester.run('no-misplaced-assertions', noMisplacedAssertions, {
    valid: [
        {
            name: 'expect outside a test package',
            code: 'describe("cart", () => { expect(cart.items).toHaveLength(0); });',
        },
        'import { expect } from "chai";\ndescribe("cart", () => { it("is empty", () => { expect(cart.items).to.be.empty; }); });',
        'import { expect } from "chai";\ndescribe("cart", () => { beforeEach(() => { expect(cart).to.exist; }); });',
        'import { expect } from "chai";\ndescribe("cart", () => { const check = () => expect(cart).to.exist; });',
        'import assert from "node:assert";\nassert.equal(add(1, 2), 3);',
        'import { expect } from "chai";\nexpect(add(1, 2)).to.equal(3);',
        'import { expect } from "vitest";\nexpectTypeOf(add).toBeFunction();',
        'import { expectTypeOf } from "vitest";\ndescribe("add", () => { expectTypeOf(add).toBeFunction(); });',
        {
            name: 'expect in a Vitest package without a named import',
            code: 'describe("cart", () => { expect(cart.items).toHaveLength(0); });',
            filename: join(root, 'vitest/a.test.ts'),
        },
    ],
    invalid: [
        {
            code: 'import { describe, expect } from "vitest";\ndescribe("cart", () => {\n    expect(cart.items).toHaveLength(0);\n});',
            errors: [{ messageId: 'misplaced', line: 3, column: 5 }],
        },
        {
            code: 'import { expect } from "chai";\ndescribe("cart", function () { expect(cart).to.exist; });',
            errors: [{ messageId: 'misplaced' }],
        },
        {
            code: 'import assert from "node:assert";\nassert.equal(add(1, 2), 3);\nit("adds", () => {});',
            errors: [{ messageId: 'misplaced', line: 2 }],
        },
        {
            code: 'import { expect } from "vitest";\nexpect(add(1, 2)).toBe(3);',
            errors: [{ messageId: 'misplaced', line: 2 }],
        },
        {
            code: 'import { test, expect } from "@playwright/test";\ntest.describe("cart", () => { expect(page).toBeDefined(); });',
            errors: [{ messageId: 'misplaced' }],
        },
        {
            code: 'expect(add(1, 2)).toBe(3);',
            filename: join(root, 'jest/a.test.ts'),
            errors: [{ messageId: 'misplaced' }],
        },
    ],
});
