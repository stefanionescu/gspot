import { ruleTester } from '#tests/setup/eslint/rule-tester.ts';
import { noUiTestDebugging } from '#eslint-plugin/rules/testing/no-ui-test-debugging.ts';

ruleTester.run('no-ui-test-debugging', noUiTestDebugging, {
    valid: [
        { code: 'cy.pause();', filename: 'page.ts' },
        { code: 'cy.get("button").click();', filename: 'page.cy.ts' },
        { code: 'import { screen } from "./screen";\nscreen.debug();', filename: 'page.test.ts' },
    ],
    invalid: [
        ...[
            'if (ready) await page.pause(); save();',
            'if (ready) page.pause(); else save();',
            'if (ready) save(); else page.pause();',
            'while (ready) page.pause(); save();',
            'for (const row of rows) page.pause(); save();',
            'label: page.pause();',
            'paused = await page.pause();',
            'page.pause(/* inspect state */);',
            'cy.get("a").debug(increment()).click();',
            'cy.get("a").debug(/* subject */).click();',
            'cy.get("a") /* target */.debug().click();',
            'cy.get("a").debug().value = 3;',
            'save(cy.get("a").debug().value);',
        ].map((code) => ({ code, filename: 'page.cy.ts', output: null, errors: [{ messageId: 'debug' as const }] })),
        {
            code: 'if (ready) { await page.pause(); } save();',
            filename: 'page.spec.ts',
            output: 'if (ready) {  } save();',
            errors: [{ messageId: 'debug', line: 1, column: 25 }],
        },
        {
            code: 'import { screen } from "@testing-library/react";\nscreen.debug(increment());',
            filename: 'page.test.ts',
            output: null,
            errors: [{ messageId: 'debug', line: 2, column: 8 }],
        },
        { code: 'cy.pause();', filename: 'page.cy.ts', output: '', errors: [{ messageId: 'debug' }] },
        {
            code: 'cy.get("button").debug().click();',
            filename: 'page.cy.ts',
            output: 'cy.get("button").click();',
            errors: [{ messageId: 'debug' }],
        },
        { code: 'await page.pause();', filename: '__tests__/page.ts', output: '', errors: [{ messageId: 'debug' }] },
        {
            code: 'import { screen, prettyDOM } from "@testing-library/react";\nscreen.debug();\nprettyDOM(view);',
            filename: 'page.test.tsx',
            output: 'import { screen, prettyDOM } from "@testing-library/react";\n\n',
            errors: [
                { messageId: 'debug', line: 2 },
                { messageId: 'debug', line: 3 },
            ],
        },
        {
            code: 'import { render } from "@testing-library/react";\nconst { debug } = render(view);\ndebug();',
            filename: 'page.spec.jsx',
            output: 'import { render } from "@testing-library/react";\nconst { debug } = render(view);\n',
            errors: [{ messageId: 'debug', line: 3 }],
        },
        {
            code: 'const paused = await page.pause();',
            filename: 'file.test.ts',
            output: null,
            errors: [{ messageId: 'debug' }],
        },
        {
            code: 'import { screen } from "@testing-library/react/pure";\nscreen.debug();',
            filename: 'page.test.tsx',
            output: 'import { screen } from "@testing-library/react/pure";\n',
            errors: [{ messageId: 'debug', line: 2 }],
        },
    ],
});
