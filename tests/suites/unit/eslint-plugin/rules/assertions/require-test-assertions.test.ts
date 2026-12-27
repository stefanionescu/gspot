import { join } from 'node:path';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createPackageRoot } from '#tests/setup/eslint/rule-tester.ts';
import { requireTestAssertions } from '#eslint-plugin/rules/assertions/require-test-assertions.ts';

const { root, ruleTester, projectServiceRuleTester } = createPackageRoot({
    cypress: { devDependencies: { cypress: '15.0.0' } },
    jasmine: { devDependencies: { 'karma-jasmine': '5.1.0' } },
    jest: { devDependencies: { jest: '30.0.0' } },
    mocha: { devDependencies: { chai: '6.0.0', mocha: '11.0.0' } },
    typed: { devDependencies: { mocha: '11.0.0' } },
    vitest: { devDependencies: { vitest: '4.0.0' } },
});
writeFileSync(
    join(root, 'tsconfig.json'),
    JSON.stringify({
        compilerOptions: { strict: true, module: 'esnext', moduleResolution: 'bundler' },
        include: ['typed/*.ts'],
    }),
);
writeFileSync(
    join(root, 'typed/helpers.ts'),
    'import { expect } from "chai";\nexport function checkTotal(value: number) { expect(value).to.equal(3); }\n',
);
writeFileSync(
    join(root, 'typed/plain.ts'),
    `export function run() { return 1; }
export function comment() { /* expect(x).toBe(3); */ return 1; }
export function text() { return "assert(false)"; }
export function unused() { const check = () => expect(1); }
`,
);
mkdirSync(join(root, 'typed/node_modules/@angular/common/http/testing'), { recursive: true });
writeFileSync(
    join(root, 'typed/node_modules/@angular/common/http/testing/index.d.ts'),
    'export declare class HttpTestingController { expectOne(url: string): unknown; flush(): void; }\n',
);
writeFileSync(join(root, 'typed/a.test.ts'), '');

ruleTester.run('require-test-assertions', requireTestAssertions, {
    valid: [
        ...[
            'const check = () => expect(x).toBe(3); check();',
            'await Promise.resolve(x).then(value => expect(value).toBe(3));',
            'if (ready) expect(x).toBe(3);',
            'if (false) save(); else expect(x).toBe(3);',
            '[1, 2].forEach((value) => expect(value).toBePositive());',
            'function check() { if (again) check(); expect(x).toBe(3); } check();',
            'await (async () => expect(x).toBe(3))();',
        ].map((body) => ({ code: `it("checks", async () => { ${body} });`, filename: join(root, 'jest/a.test.ts') })),
        'it("adds", () => { run(); });',
        'import { expect } from "chai";\nit("adds", () => { expect(add(1, 2)).to.equal(3); });',
        'import chai from "chai";\nit("reads", () => { value.should.be.true; });',
        'import chai from "chai";\nit("reads", () => { value.should.have.lengthOf(2); });',
        'import { it } from "mocha";\nimport assert from "node:assert";\nit("adds", () => { assert.equal(add(1, 2), 3); });',
        'import { expect } from "chai";\nfunction check(value) { expect(value).to.equal(1); }\nit("adds", () => { check(run()); });',
        'import { expect } from "chai";\nconst check = (value) => expect(value).to.equal(1);\nit("adds", () => check(run()));',
        'import { expect } from "chai";\nit("loads", (done) => { load().then(() => {}, done); });',
        'import { expect } from "chai";\nit("loads", (done) => { stream.subscribe({ error: done }); });',
        'import { it, expect } from "vitest";\nit("adds", () => { expect(add(1, 2)).toBe(3); });',
        'import { it } from "mocha";\nimport request from "supertest";\nit("serves", () => request(app).get("/").expect(200));',
        'import test from "node:test";\nimport assert from "node:assert";\ntest("adds", (t) => { t.assert.ok(add(1, 2)); });',
        'import { expect } from "chai";\ndescribe("cart", () => { run(); });',
        'import { expect } from "chai";\ntest.step("pays", () => { run(); });',
        { code: 'it("shows", () => { cy.get("a").should("be.visible"); });', filename: join(root, 'cypress/a.cy.ts') },
        { code: 'test("adds", () => { expect(add(1, 2)).toBe(3); });', filename: join(root, 'jest/a.test.ts') },
        { code: 'it("adds", () => { expect(add(1, 2)).toBe(3); });', filename: join(root, 'jasmine/a.spec.ts') },
        {
            code: 'describe("sum", () => { it("adds", () => { expect(sum(1, 2)).toBe(3); }); });',
            filename: join(root, 'vitest/sum.test.ts'),
        },
        { code: 'it("adds", () => { expect(x).to.equal(3); });', filename: join(root, 'mocha/a.test.ts') },
        {
            code: 'import "chai/register-expect";\nit("adds", () => { expect(add(1, 2)).to.equal(3); });',
            filename: join(root, 'mocha/b.test.ts'),
        },
    ],
    invalid: [
        ...[
            'const unused = () => expect(x).toBe(3);',
            'function unused() { expect(x).toBe(3); }',
            'const never = false; if (never) expect(x).toBe(3);',
            'if (false) expect(x).toBe(3);',
            'if (true) save(); else expect(x).toBe(3);',
            'false && expect(x).toBe(3);',
            'true || expect(x).toBe(3);',
            'false ? expect(x).toBe(3) : save();',
            'while (false) expect(x).toBe(3);',
            'function check() { check(); } check();',
            'return; expect(x).toBe(3);',
        ].map((body) => ({
            code: `it("saves", () => { save(); ${body} });`,
            filename: join(root, 'jest/a.test.ts'),
            errors: [{ messageId: 'missing' as const, line: 1, column: 1 }],
        })),
        {
            code: 'import { expect } from "chai";\nit("adds", () => { add(1, 2); });',
            errors: [{ messageId: 'missing', line: 2, column: 1 }],
        },
        {
            code: 'import { expect } from "chai";\nit.only("adds", function () { run(); });',
            errors: [{ messageId: 'missing', line: 2, column: 1 }],
        },
        ...[
            'import chai from "chai";\nit("reads", () => { value.should.be; });',
            'import chai from "chai";\nit("reads", () => { value.should(); });',
            'import test from "node:test";\nimport assert from "node:assert";\ntest("adds", (done, t) => { t.assert.ok(add(1, 2)); });',
            'import { expect } from "chai";\nit("loads", (done) => { run(); done(); });',
            'import { expect } from "chai";\nfunction check(value) { log(value); }\nit("adds", () => { check(run()); });',
            'import { test, expect } from "vitest";\ntest("adds", () => { expect.assertions(1); });',
            'import { expect } from "chai";\nit.concurrent("adds", () => { add(1, 2); });',
            'import { expect } from "chai";\ntest.each([1])("adds %i", (value) => { add(value); });',
            'import { test as base } from "@playwright/test";\nconst test = base.extend({});\ntest("opens", async ({ page }) => { await page.goto("/"); });',
            'import { expect } from "chai";\nfunction check(run) { expect(1).to.equal(1); it("runs", () => { run(); }); }',
        ].map((code) => ({ code, errors: [{ messageId: 'missing' as const }] })),
        {
            code: 'it("shows", () => { cy.get("a").click(); });',
            filename: join(root, 'cypress/a.cy.ts'),
            errors: [{ messageId: 'missing' }],
        },
        {
            code: 'it("saves", () => { save(); });',
            filename: join(root, 'jasmine/a.spec.ts'),
            errors: [{ messageId: 'missing' }],
        },
    ],
});

projectServiceRuleTester.run('require-test-assertions with types', requireTestAssertions, {
    valid: [
        {
            code: 'import { expect } from "chai";\nimport { checkTotal } from "./helpers";\nit("adds", () => { checkTotal(3); });',
            filename: join(root, 'typed/a.test.ts'),
        },
        {
            code: 'import { HttpTestingController } from "@angular/common/http/testing";\ndeclare const http: HttpTestingController;\nit("loads", () => { http.expectOne("/cart"); });',
            filename: join(root, 'typed/a.test.ts'),
        },
    ],
    invalid: [
        ...['comment', 'text', 'unused'].map(
            (name) =>
                `import { expect } from "chai";\nimport { ${name} } from "./plain";\nit("adds", () => { ${name}(); });`,
        ),
        'import { expect } from "chai";\nimport { run } from "./plain";\nit("adds", () => { run(); });',
        'import { HttpTestingController } from "@angular/common/http/testing";\ndeclare const http: HttpTestingController;\nit("loads", () => { http.flush(); });',
        'import { expect } from "chai";\nit("logs", () => { console.assert(ready); });',
    ].map((code) => ({ code, filename: join(root, 'typed/a.test.ts'), errors: [{ messageId: 'missing' as const }] })),
});
