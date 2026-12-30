import { createRule } from '../../rule.ts';
import { getMemberRoot } from '../../language/syntax.ts';
import { getReceivedValue } from '../../libraries/assertions.ts';
import { hasEnclosingTestCall } from '../../libraries/testing.ts';
import type { OrderedArguments } from '../../types/assertions.ts';
import { ASTUtils, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { ORDERED_ASSERTIONS, ORDERED_EXPECT_METHODS } from '../../config/assertions/styles.ts';

function getAssertArguments(call: TSESTree.CallExpression): OrderedArguments | undefined {
    const { callee } = call;
    const [first, second] = call.arguments;
    if (
        second === undefined ||
        callee.type !== AST_NODE_TYPES.MemberExpression ||
        !ASTUtils.isIdentifier(callee.object)
    )
        return undefined;
    const format = `${callee.object.name}.${ASTUtils.getPropertyName(callee) ?? ''}`;
    const isOrdered = ORDERED_ASSERTIONS.has(format) && first !== undefined;
    return isOrdered ? { first, second, format: `${format}(actual, expected)` } : undefined;
}

function getExpectArguments(call: TSESTree.CallExpression): OrderedArguments | undefined {
    if (call.callee.type !== AST_NODE_TYPES.MemberExpression) return undefined;
    const method = ASTUtils.getPropertyName(call.callee) ?? '';
    const first = getReceivedValue(getMemberRoot(call.callee.object));
    const [second] = call.arguments;
    const isOrdered = ORDERED_EXPECT_METHODS.has(method) && first !== undefined && second !== undefined;
    return isOrdered ? { first, second, format: `expect(actual).to.${method}(expected)` } : undefined;
}

export const noInvertedAssertions = createRule<[], 'swap' | 'swapArguments'>({
    name: 'no-inverted-assertions',
    meta: {
        defaultOptions: [],
        type: 'suggestion',
        hasSuggestions: true,
        docs: {
            level: 'recommended',
            description:
                'Inside `it`, `specify`, or `test`, this rule flags a literal actual value paired with a nonliteral expected value. It checks `assert.equal`, `strictEqual`, `deepEqual`, `closeTo`, and their negations. It also covers `expect` chains using `equal`, `eql`, or `closeTo`, and `fail` on `assert`, `expect`, or `should`.',
            why: 'A failure message names the expected and the actual value. With the arguments swapped, it shows the code result as the expected value and misleads the reader.',
            fix: 'Pass the value that the code computes first and the literal it should equal second.',
            example: '`assert.equal(3, total)` reports `swap`. Write `assert.equal(total, 3)`.',
        },
        schema: [],
        messages: {
            swap: 'Swap these 2 arguments so they are in the correct order: {{format}}.',
            swapArguments: 'Swap the arguments.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            CallExpression(node) {
                const ordered = getAssertArguments(node) ?? getExpectArguments(node);
                const isInverted =
                    ordered?.first.type === AST_NODE_TYPES.Literal && ordered.second.type !== AST_NODE_TYPES.Literal;
                if (!isInverted || !hasEnclosingTestCall(node, source, ({ kind }) => kind === 'test')) return;
                const { first, second, format } = ordered;
                context.report({
                    node: second,
                    messageId: 'swap',
                    data: { format },
                    suggest: [
                        {
                            messageId: 'swapArguments',
                            fix: (fixer) => [
                                fixer.replaceText(first, source.getText(second)),
                                fixer.replaceText(second, source.getText(first)),
                            ],
                        },
                    ],
                });
            },
        };
    },
});
