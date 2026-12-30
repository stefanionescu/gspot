import { createRule } from '../../rule.ts';
import { EXCLUSIVE_TEST_NAMES } from '../../config/testing.ts';
import { type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { getCalleeChain, isPlaywrightSuite } from '../../libraries/testing.ts';

/**
Check whether a member such as `it.only` starts the callee of a call, also through the table call of
`it.only.each(table)("adds", run)`.
*/
function isCalled(node: TSESTree.MemberExpression | TSESTree.CallExpression): boolean {
    const { parent } = node;
    if (parent.type === AST_NODE_TYPES.MemberExpression) return parent.object === node && isCalled(parent);
    if (parent.type !== AST_NODE_TYPES.CallExpression || parent.callee !== node) return false;
    return getCalleeChain(node) !== undefined || isCalled(parent);
}

export const noExclusiveTests = createRule<[], 'exclusive' | 'removeOnly'>({
    name: 'no-exclusive-tests',
    meta: {
        defaultOptions: [],
        type: 'problem',
        hasSuggestions: true,
        docs: {
            level: 'recommended',
            description:
                "This rule flags `.only` on `describe`, `context`, `it`, `specify`, and `test`. It also covers Playwright's `test.describe` and its `parallel` and `serial` modifiers.",
            why: 'An exclusive test makes the runner skip every other test of the file or the run, so the suite passes while most of it never runs.',
            fix: 'Remove `.only` before you commit.',
            example: '`it.only("adds", run)` reports `exclusive`. Write `it("adds", run)`.',
        },
        schema: [],
        messages: {
            exclusive: 'Remove ".only" from this test, so the other tests run too.',
            removeOnly: 'Remove ".only".',
        },
    },
    create(context) {
        return {
            'MemberExpression[computed=false][property.name="only"]': function (member: TSESTree.MemberExpression) {
                const { object } = member;
                const isExclusive =
                    (object.type === AST_NODE_TYPES.Identifier && EXCLUSIVE_TEST_NAMES.has(object.name)) ||
                    isPlaywrightSuite(object);
                if (!isExclusive || !isCalled(member)) return;
                context.report({
                    node: member.property,
                    messageId: 'exclusive',
                    suggest: [
                        {
                            messageId: 'removeOnly',
                            fix: (fixer) => fixer.removeRange([object.range[1], member.property.range[1]]),
                        },
                    ],
                });
            },
        };
    },
});
