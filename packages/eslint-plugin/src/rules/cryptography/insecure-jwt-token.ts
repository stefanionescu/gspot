import { createRule } from '../../rule.ts';
import { getQualifiedName } from '../../language/modules.ts';
import { NO_ALGORITHM, JWT_FUNCTIONS, JWT_OPTIONS_ARGUMENT } from '../../config/cryptography.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { getOptionValue, getExpressionValue, getOptionProperties } from '../../language/expressions.ts';

function isUnsignedVerify(
    call: TSESTree.CallExpression,
    options: TSESTree.ObjectExpression,
    source: TSESLint.SourceCode,
): boolean {
    const algorithms = getOptionProperties(options, source).get('algorithms');
    const list = algorithms ? getExpressionValue(algorithms.value, source) : undefined;
    const [, key] = call.arguments;
    return list?.type === AST_NODE_TYPES.ArrayExpression
        ? list.elements.some(
              (element) =>
                  element !== null &&
                  ASTUtils.getStaticValue(element, source.getScope(element))?.value === NO_ALGORITHM,
          )
        : !algorithms && key?.type === AST_NODE_TYPES.Literal && key.value === null;
}

function findUnsignedUse(
    call: TSESTree.CallExpression,
    options: TSESTree.ObjectExpression,
    source: TSESLint.SourceCode,
): 'unsignedSign' | 'unsignedVerify' | undefined {
    const name = getQualifiedName(call, source);
    if (name === JWT_FUNCTIONS.verify) return isUnsignedVerify(call, options, source) ? 'unsignedVerify' : undefined;
    const algorithm = name === JWT_FUNCTIONS.sign ? getOptionValue(options, 'algorithm', source) : undefined;
    return algorithm?.value === NO_ALGORITHM ? 'unsignedSign' : undefined;
}

export const insecureJwtToken = createRule<[], 'unsignedSign' | 'unsignedVerify'>({
    name: 'insecure-jwt-token',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule flags `jsonwebtoken` calls that sign with `none` or allow `none` in the verification algorithms. It also checks verification calls that pass a `null` key without specifying `algorithms`.',
            why: 'A token without a signature proves nothing, so anyone can forge it.',
            fix: 'Sign with a strong algorithm such as `RS256` or `HS256`, and list only strong algorithms in the `algorithms` option of `verify`.',
            example:
                'The call `jwt.sign(claims, key, { algorithm: "none" })` reports `unsignedSign`. Pass `{ algorithm: "RS256" }`.',
        },
        schema: [],
        messages: {
            unsignedSign: 'Sign this token with a strong algorithm, not none.',
            unsignedVerify: 'Verify this token only with strong algorithms. Set algorithms, and leave out none.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            CallExpression(node) {
                const options = getExpressionValue(node.arguments[JWT_OPTIONS_ARGUMENT], source);
                const messageId =
                    options?.type === AST_NODE_TYPES.ObjectExpression
                        ? findUnsignedUse(node, options, source)
                        : undefined;
                if (messageId !== undefined) context.report({ node: node.callee, messageId });
            },
        };
    },
});
