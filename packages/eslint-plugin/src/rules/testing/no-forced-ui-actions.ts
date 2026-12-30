import { createRule } from '../../rule.ts';
import type { MemberCall } from '../../types/plugin.ts';
import { listBodyNodes } from '../../language/syntax.ts';
import type { UiFrameworks } from '../../types/testing.ts';
import { isCypressChain, selectFramework } from '../../libraries/testing.ts';
import { CYPRESS_ACTIONS, PLAYWRIGHT_ACTIONS, PLAYWRIGHT_LOCATOR } from '../../config/testing.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { getLiteralValue, getExpressionValue, getOptionProperties } from '../../language/expressions.ts';

/**
Check whether the value of an action receiver holds a Playwright locator query. A locator, an element handle, and an
entry of `all()` take the `force` option alike, so the receiver does not have to be a locator.
*/
function hasLocatorQuery(node: TSESTree.Node, source: TSESLint.SourceCode): boolean {
    const value = getExpressionValue(node, source);
    return (
        value !== undefined &&
        listBodyNodes(value, source).some(
            (each) =>
                each.type === AST_NODE_TYPES.CallExpression &&
                each.callee.type === AST_NODE_TYPES.MemberExpression &&
                PLAYWRIGHT_LOCATOR.test(ASTUtils.getPropertyName(each.callee) ?? ''),
        )
    );
}

function getActionPosition(
    node: MemberCall,
    source: TSESLint.SourceCode,
    frameworks: UiFrameworks,
): number | undefined {
    const name = ASTUtils.getPropertyName(node.callee);
    const cypress =
        frameworks.hasCypress && isCypressChain(node.callee.object, source) ? CYPRESS_ACTIONS.get(name) : undefined;
    const playwright =
        frameworks.hasPlaywright && hasLocatorQuery(node.callee.object, source)
            ? PLAYWRIGHT_ACTIONS.get(name)
            : undefined;
    return cypress ?? playwright;
}

export const noForcedUiActions = createRule<[], 'force'>({
    name: 'no-forced-ui-actions',
    meta: {
        defaultOptions: [],
        type: 'suggestion',
        docs: {
            level: 'recommended',
            description:
                'This rule flags `{ force: true }` on Cypress and Playwright actions such as `click` or `type`.',
            why: 'A forced action skips the checks that the element is visible, enabled, and not covered, so the test passes where a user could not act.',
            fix: 'Remove the option, and wait for the element to be ready, or fix what covers it.',
            example:
                '`cy.get("button").click({ force: true })` reports `force`. Write `cy.get("button").should("be.visible").click()`.',
        },
        schema: [],
        messages: { force: 'Remove this forced interaction and wait for the element to be actionable instead.' },
    },
    create(context) {
        const frameworks = {
            hasCypress: selectFramework(context, ['cypress']) !== undefined,
            hasPlaywright: selectFramework(context, ['playwright']) !== undefined,
        };
        if (!frameworks.hasCypress && !frameworks.hasPlaywright) return {};
        const source = context.sourceCode;
        return {
            'CallExpression[callee.type="MemberExpression"]': function (node: MemberCall) {
                const position = getActionPosition(node, source, frameworks);
                const options =
                    position !== undefined && node.arguments.length > position ? node.arguments.at(-1) : undefined;
                const force = getOptionProperties(options, source).get('force');
                if (force !== undefined && getLiteralValue(force.value, source) === true)
                    context.report({ node: force, messageId: 'force' });
            },
        };
    },
});
