import { buildRuleTester } from '#tests/setup/eslint/rule-tester.ts';
import { noFixedTestWaits } from '#eslint-plugin/rules/testing/no-fixed-test-waits.ts';

buildRuleTester().run('no-fixed-test-waits', noFixedTestWaits, {
    valid: [
        { filename: 'page.ts', code: 'page.waitForTimeout(1000); cy.wait(1000);' },
        { filename: 'page.test.ts', code: 'cy.wait("@request");' },
        { filename: 'page.test.ts', code: 'other.wait(1000); other.waitForTimeout(1000);' },
        { filename: 'page.test.ts', code: 'page["waitForTimeout"](1000); cy["wait"](1000);' },
        { filename: 'page.test.ts', code: 'let delay = 1000; delay = other; cy.wait(delay);' },
        { filename: 'page.test.ts', code: 'cy.wait(~1000);' },
        { filename: 'page.test.ts', code: 'const cy = { wait() {} };\ncy.wait(500);' },
    ],
    invalid: [
        { filename: 'page.e2e.cts', code: 'page.waitForTimeout(delay);', errors: [{ messageId: 'wait' }] },
        { filename: '__tests__/page.ts', code: 'page.waitForTimeout(1000);', errors: [{ messageId: 'wait' }] },
        {
            filename: '__mocks__/page.ts',
            code: 'cy.get("button").click().wait(1000);',
            errors: [{ messageId: 'wait' }],
        },
        {
            filename: 'page.test.ts',
            code: 'let delay; delay = -1000; cy.wait(delay);',
            errors: [{ messageId: 'wait' }],
        },
    ],
});
