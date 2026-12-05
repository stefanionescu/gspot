import { createRule } from '../../rule.ts';
import { getModuleName } from '../../language/modules.ts';
import { listArgumentValues } from '../../language/expressions.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

import {
    POWERED_BY_HEADER,
    POWERED_BY_FACTORIES,
    POWERED_BY_MIDDLEWARE,
    POWERED_BY_ARGUMENT_COUNT,
} from '../../config/servers.ts';

function hasHeaderProtection(node: TSESTree.CallExpressionArgument, source: TSESLint.SourceCode): boolean {
    const value = node.type === AST_NODE_TYPES.SpreadElement ? node.argument : node;
    return listArgumentValues([value], source).some((middleware) => {
        const name =
            middleware.type === AST_NODE_TYPES.CallExpression ? getModuleName(middleware.callee, source) : undefined;
        return name !== undefined && POWERED_BY_MIDDLEWARE.has(name);
    });
}

function isHeaderDisabled(call: TSESTree.CallExpression, method: string | null, source: TSESLint.SourceCode): boolean {
    if (method === 'use') return call.arguments.some((argument) => hasHeaderProtection(argument, source));
    const [header, enabled] = call.arguments.map((argument) => ASTUtils.getStaticValue(argument)?.value);
    if (String(header).toLowerCase() !== POWERED_BY_HEADER) return false;
    return (
        (method === 'disable' && call.arguments.length === 1) ||
        (method === 'set' && call.arguments.length === POWERED_BY_ARGUMENT_COUNT && enabled === false)
    );
}

function isProtected(variable: TSESLint.Scope.Variable, source: TSESLint.SourceCode, creationOffset: number): boolean {
    return variable.references
        .filter(({ identifier }) => identifier.range[0] > creationOffset)
        .some(({ identifier }) => {
            const { parent } = identifier;
            if (parent.type === AST_NODE_TYPES.ReturnStatement) return true;
            if (parent.type === AST_NODE_TYPES.CallExpression) return parent.callee.range[0] !== identifier.range[0];
            if (parent.type !== AST_NODE_TYPES.MemberExpression || parent.object.range[0] !== identifier.range[0])
                return false;
            const call = parent.parent;
            return (
                call.type === AST_NODE_TYPES.CallExpression &&
                call.callee === parent &&
                isHeaderDisabled(call, ASTUtils.getPropertyName(parent), source)
            );
        });
}

export const noPoweredByHeader = createRule<[], 'header'>({
    name: 'no-powered-by-header',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description: 'Requires an Express application to disable its X-Powered-By header.',
            why: 'The default response header tells clients which server framework handles their requests.',
            fix: "Call app.disable('x-powered-by') after creating the application, or install middleware that removes the header.",
            example: "`const app = express(); app.disable('x-powered-by');` disables the framework header.",
        },
        schema: [],
        messages: {
            header: "Disable the framework header with app.disable('x-powered-by') after creating this application.",
        },
    },
    create(context) {
        const applications: TSESTree.VariableDeclarator[] = [];
        return {
            VariableDeclarator(node) {
                if (node.id.type !== AST_NODE_TYPES.Identifier || node.init?.type !== AST_NODE_TYPES.CallExpression)
                    return;
                const name = getModuleName(node.init.callee, context.sourceCode);
                if (name !== undefined && POWERED_BY_FACTORIES.has(name)) applications.push(node);
            },
            'Program:exit': function () {
                for (const declaration of applications) {
                    const variables = context.sourceCode.getDeclaredVariables(declaration);
                    if (
                        variables.every(
                            (variable) => !isProtected(variable, context.sourceCode, declaration.id.range[0]),
                        )
                    )
                        context.report({ node: declaration.id, messageId: 'header' });
                }
            },
        };
    },
});
