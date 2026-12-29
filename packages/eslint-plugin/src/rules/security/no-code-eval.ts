import { createRule } from '../../rule.ts';
import type { CallNode } from '../../types/plugin.ts';
import { getQualifiedName } from '../../language/modules.ts';
import { isDynamicString } from '../../language/expressions.ts';
import { SCRIPT_URL, EVAL_FUNCTIONS } from '../../config/security.ts';
import { ASTUtils, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

function getLeftmostText(node: TSESTree.BinaryExpression): string {
    let left: TSESTree.Node = node.left;
    while (left.type === AST_NODE_TYPES.BinaryExpression && left.operator === '+') left = left.left;
    return ASTUtils.getStringIfConstant(left) ?? '';
}

export const noCodeEval = createRule<[], 'dynamicCode' | 'scriptUrl'>({
    name: 'no-code-eval',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'Finds code that runs a string as code: `eval`, `Function`, and the `vm` module functions called with an argument that is not a literal, and `javascript:` URLs built from a template literal or a concatenation with a computed part.',
            why: 'Code built at run time can run whatever an attacker puts into its input.',
            fix: 'Call the code directly, or select it from a fixed table of functions. Pass data as data, such as through `JSON.parse`.',
            example:
                'The call `eval(userInput)` reports `dynamicCode`. Call the function that the input names from a fixed table, such as `handlers[name]()`.',
        },
        schema: [],
        messages: {
            dynamicCode: 'This call runs code built at run time. Call the code directly instead.',
            scriptUrl: 'This javascript: URL runs code built at run time. Call the code directly instead.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        const checkCall = (call: CallNode): void => {
            const isDynamic = call.arguments.some(
                (argument) =>
                    argument.type !== AST_NODE_TYPES.Literal &&
                    (argument.type !== AST_NODE_TYPES.TemplateLiteral || argument.expressions.length > 0),
            );
            const isNamed = ['Identifier', 'MemberExpression'].includes(call.callee.type);
            if (isNamed && isDynamic && EVAL_FUNCTIONS.has(getQualifiedName(call, source)))
                context.report({ node: call.callee, messageId: 'dynamicCode' });
        };
        return {
            CallExpression: checkCall,
            NewExpression: checkCall,
            'TemplateLiteral[expressions.length>0]': function (node: TSESTree.TemplateLiteral) {
                const [head] = node.quasis;
                const text = head?.value.raw ?? '';
                if (SCRIPT_URL.test(text)) context.report({ node, messageId: 'scriptUrl' });
            },
            'BinaryExpression[operator="+"]': function (node: TSESTree.BinaryExpression) {
                const isOutermost =
                    node.parent.type !== AST_NODE_TYPES.BinaryExpression || node.parent.operator !== '+';
                if (isOutermost && isDynamicString(node) && SCRIPT_URL.test(getLeftmostText(node)))
                    context.report({ node, messageId: 'scriptUrl' });
            },
        };
    },
});
