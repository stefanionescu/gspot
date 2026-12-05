import { createRule } from '../../rule.ts';
import { listChildren } from '../../language/syntax.ts';
import type { FunctionNode } from '../../types/plugin.ts';
import type { TrivialFunctionsOptions } from '../../types/functions.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

import {
    ONE_STATEMENT,
    TYPE_DECLARATIONS,
    EXECUTABLE_DECLARATIONS,
    TRANSPARENT_EXPRESSIONS,
    NAMED_FUNCTION_SELECTOR,
    NON_EXECUTABLE_STATEMENTS,
    TRIVIAL_FUNCTION_STATEMENTS,
    TRIVIAL_FUNCTION_OPTIONS_SCHEMA,
} from '../../config/functions.ts';

const isTransparentExpression = ASTUtils.isNodeOfTypes(TRANSPARENT_EXPRESSIONS.map((type) => AST_NODE_TYPES[type]));

function countStatements(node: TSESTree.Node, visitorKeys: TSESLint.SourceCode['visitorKeys']): number {
    if (TYPE_DECLARATIONS.has(node.type)) return 0;
    const isExpressionBody = ASTUtils.isFunction(node) && node.body.type !== AST_NODE_TYPES.BlockStatement;
    const isStatement = node.type.endsWith('Statement') && !NON_EXECUTABLE_STATEMENTS.has(node.type);
    const own = Number(isExpressionBody || isStatement || EXECUTABLE_DECLARATIONS.has(node.type));
    return listChildren(node, visitorKeys).reduce((total, child) => total + countStatements(child, visitorKeys), own);
}

/**
List the functions that a named place holds: the place itself when it is a function, or each function that a
conditional, a logical expression, or a type assertion there can evaluate to.
*/
function listNamedFunctions(value: TSESTree.Node, visitorKeys: TSESLint.SourceCode['visitorKeys']): FunctionNode[] {
    if (ASTUtils.isFunction(value)) return [value];
    if (!isTransparentExpression(value)) return [];
    return listChildren(value, visitorKeys).flatMap((child) => listNamedFunctions(child, visitorKeys));
}

export const noTrivialFunctions = createRule<TrivialFunctionsOptions, 'trivial'>({
    name: 'no-trivial-functions',
    meta: {
        defaultOptions: [{ trivialFunctionStatements: TRIVIAL_FUNCTION_STATEMENTS }],
        type: 'suggestion',
        docs: {
            example:
                'An exported `function one() { return 1; }` that two calls use reports `trivial`, and each call `one()` becomes `1`.',
            level: 'all',
            description:
                'Reports each function declaration, function bound to a variable or to `export default`, and class member of `trivialFunctionStatements` statements or fewer, nested functions included.',
            why: 'An unnecessary function adds another name and another place to read.',
            fix: 'Inline the function into each of its callers and delete it.',
        },
        schema: [TRIVIAL_FUNCTION_OPTIONS_SCHEMA],
        messages: {
            trivial: 'The {{name}} has {{statements}}. Inline it into its callers and delete it.',
        },
    },
    create(context, [options]) {
        const limit = options.trivialFunctionStatements;
        const source = context.sourceCode;
        return {
            [NAMED_FUNCTION_SELECTOR](value: TSESTree.Node) {
                for (const node of listNamedFunctions(value, source.visitorKeys)) {
                    const count = countStatements(node, source.visitorKeys);
                    if (count > limit) continue;
                    context.report({
                        node,
                        messageId: 'trivial',
                        data: {
                            name: ASTUtils.getFunctionNameWithKind(node, source),
                            statements: count === 1 ? ONE_STATEMENT : `${String(count)} statements`,
                        },
                    });
                }
            },
        };
    },
});
