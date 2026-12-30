import { createRule } from '../../rule.ts';
import { ASTUtils, type TSESTree } from '@typescript-eslint/utils';
import { getTestCall, selectFramework } from '../../libraries/testing.ts';
import { TEST_CALL_FRAMEWORKS, RUNNING_TEST_MODIFIERS } from '../../config/testing.ts';

export const noEmptyTestTitles = createRule<[], 'empty'>({
    name: 'no-empty-test-titles',
    meta: {
        defaultOptions: [],
        type: 'suggestion',
        docs: {
            level: 'recommended',
            description: 'Tests and suites with callbacks need a title that contains more than whitespace.',
            why: 'A failure report uses the test title to identify the case. A blank title makes that case hard to find.',
            fix: 'Name the behavior that the test checks.',
            example: '`it("", run)` reports `empty`. Write `it("adds the tax to the total", run)`.',
        },
        schema: [],
        messages: { empty: 'Replace this empty or blank title with a name for the behavior under test.' },
    },
    create(context) {
        if (selectFramework(context, TEST_CALL_FRAMEWORKS) === undefined) return {};
        return {
            'CallExpression[arguments.0.type=/^(Literal|TemplateLiteral)$/]': function (call: TSESTree.CallExpression) {
                const testCall = getTestCall(call, context.sourceCode);
                if (
                    testCall === undefined ||
                    !testCall.modifiers.every((modifier) => RUNNING_TEST_MODIFIERS.has(modifier)) ||
                    testCall.kind === 'hook' ||
                    testCall.callback === undefined
                )
                    return;
                const title = call.arguments.find(
                    (argument, index) => index === 0 && ASTUtils.getStringIfConstant(argument)?.trim() === '',
                );
                if (title !== undefined) context.report({ node: title, messageId: 'empty' });
            },
        };
    },
});
