import { createRule } from '../../rule.ts';
import { getTypes } from '../../language/checker.ts';
import type { FunctionNode } from '../../types/plugin.ts';
import { findAssignedVariable } from '../../language/variables.ts';
import { listChildren, listBodyNodes } from '../../language/syntax.ts';
import type { TrivialFunctionsOptions } from '../../types/functions.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

import {
    ROUTE_MODULE,
    ONE_STATEMENT,
    ROUTE_EXPORTS,
    DECISION_NODES,
    TYPE_DECLARATIONS,
    DECISION_OPERATORS,
    MINIMUM_DECISION_CALLS,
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

function isContractMember(
    member: TSESTree.MethodDefinition | TSESTree.PropertyDefinition,
    source: TSESLint.SourceCode,
): boolean {
    if (member.override) return true;
    const { key } = member;
    if (member.computed || !ASTUtils.isIdentifier(key)) return false;
    const body = member.parent;
    if (
        body.body.some(
            (other) =>
                other.type === AST_NODE_TYPES.MethodDefinition &&
                other.value.type === AST_NODE_TYPES.TSEmptyBodyFunctionExpression &&
                ASTUtils.isIdentifier(other.key) &&
                other.key.name === key.name,
        )
    )
        return true;
    if (member.accessibility === 'private' || member.static) return false;
    return body.parent.implements.some((contract) => {
        const types = getTypes({ sourceCode: source });
        if (types !== undefined) return types.get(contract).getProperty(key.name) !== undefined;
        if (!ASTUtils.isIdentifier(contract.expression)) return false;
        const definition = ASTUtils.findVariable(source.getScope(contract), contract.expression);
        return (
            definition?.defs.some(
                ({ node }) =>
                    node.type === AST_NODE_TYPES.TSInterfaceDeclaration &&
                    node.body.body.some(
                        (entry) => 'key' in entry && ASTUtils.isIdentifier(entry.key) && entry.key.name === key.name,
                    ),
            ) === true
        );
    });
}

function isEntryPoint(node: FunctionNode, source: TSESLint.SourceCode, path: string): boolean {
    const { parent } = node;
    if (parent.type === AST_NODE_TYPES.MethodDefinition && parent.kind === 'constructor') return true;
    if (parent.type === AST_NODE_TYPES.MethodDefinition || parent.type === AST_NODE_TYPES.PropertyDefinition)
        return isContractMember(parent, source);
    if (
        node.type === AST_NODE_TYPES.FunctionDeclaration &&
        source
            .getDeclaredVariables(node)
            .some((variable) =>
                variable.defs.some(({ node: declaration }) => declaration.type === AST_NODE_TYPES.TSDeclareFunction),
            )
    )
        return true;
    return ROUTE_MODULE.test(path) && isRouteExport(node);
}

function isRouteExport(node: FunctionNode): boolean {
    const { parent } = node;
    if (parent.type === AST_NODE_TYPES.VariableDeclarator)
        return (
            parent.parent.parent.type === AST_NODE_TYPES.ExportNamedDeclaration &&
            ASTUtils.isIdentifier(parent.id) &&
            ROUTE_EXPORTS.has(parent.id.name)
        );
    return (
        parent.type === AST_NODE_TYPES.ExportNamedDeclaration &&
        node.type === AST_NODE_TYPES.FunctionDeclaration &&
        node.id !== null &&
        ROUTE_EXPORTS.has(node.id.name)
    );
}

function isSharedDecision(node: FunctionNode, source: TSESLint.SourceCode): boolean {
    const variable =
        node.type === AST_NODE_TYPES.FunctionDeclaration
            ? source.getDeclaredVariables(node).find((entry) => entry.name === node.id?.name)
            : findAssignedVariable(node, source);
    const calls = variable?.references.filter(({ identifier }) => {
        const { parent } = identifier;
        return (
            parent.type === AST_NODE_TYPES.CallExpression &&
            parent.callee === identifier &&
            (identifier.range[0] < node.range[0] || identifier.range[0] > node.range[1])
        );
    });
    if (calls === undefined || calls.length < MINIMUM_DECISION_CALLS) return false;
    return listBodyNodes(node.body, source).some(
        (expression) =>
            DECISION_NODES.has(expression.type) ||
            (expression.type === AST_NODE_TYPES.BinaryExpression && DECISION_OPERATORS.has(expression.operator)),
    );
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
                'This rule flags named functions with at most `trivialFunctionStatements` statements, counting nested statements too. It skips recognized contracts, route handlers, and decisions called twice in the same file.',
            why: 'An unnecessary function adds another name and another place to read.',
            fix: 'Inline wrappers at their call sites. Keep shared decisions and required entry points.',
        },
        schema: [TRIVIAL_FUNCTION_OPTIONS_SCHEMA],
        messages: {
            trivial:
                'The {{name}} has {{statements}}. Inline a wrapper. Keep shared decisions and required entry points.',
        },
    },
    create(context, [options]) {
        const limit = options.trivialFunctionStatements;
        const source = context.sourceCode;
        return {
            [NAMED_FUNCTION_SELECTOR](value: TSESTree.Node) {
                for (const node of listNamedFunctions(value, source.visitorKeys)) {
                    const count = countStatements(node, source.visitorKeys);
                    if (count > limit || isEntryPoint(node, source, context.filename) || isSharedDecision(node, source))
                        continue;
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
