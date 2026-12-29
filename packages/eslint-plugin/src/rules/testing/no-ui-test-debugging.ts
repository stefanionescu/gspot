import { createRule } from '../../rule.ts';
import { listSiblingStatements } from '../../language/syntax.ts';
import { DEBUG_METHODS, TESTING_LIBRARY_DEBUGGERS } from '../../config/testing.ts';
import { isLibraryName, isCypressChain, isTestRelatedPath } from '../../libraries/testing.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

function isDebugCommand(callee: TSESTree.Node, source: TSESLint.SourceCode): boolean {
    if (callee.type !== AST_NODE_TYPES.MemberExpression)
        return TESTING_LIBRARY_DEBUGGERS.some((command) => isLibraryName(callee, command, source));
    const receiver = callee.object;
    const kinds = new Set([
        ...(isCypressChain(receiver, source) ? ['cypress'] : []),
        ...(ASTUtils.isIdentifier(receiver) && receiver.name === 'page' ? ['page'] : []),
        ...(TESTING_LIBRARY_DEBUGGERS.some((command) => isLibraryName(callee, command, source)) ? ['library'] : []),
    ]);
    return (DEBUG_METHODS.get(ASTUtils.getPropertyName(callee)) ?? []).some((kind) => kinds.has(kind));
}

function getChainRemoval(
    call: TSESTree.CallExpression,
    receiver: TSESTree.Node,
    source: TSESLint.SourceCode,
): [number, number] | undefined {
    if (!isCypressChain(receiver, source)) return undefined;
    const { parent } = call;
    const isChained =
        parent.type === AST_NODE_TYPES.MemberExpression &&
        parent.object === call &&
        parent.parent.type === AST_NODE_TYPES.CallExpression &&
        parent.parent.callee === parent;
    if (parent.type !== AST_NODE_TYPES.ExpressionStatement && !isChained) return undefined;
    const start = receiver.range[1];
    if (source.getCommentsInside(call).some((comment) => comment.range[0] >= start)) return undefined;
    return [start, call.range[1]];
}

function getCallRemoval(call: TSESTree.CallExpression, source: TSESLint.SourceCode): [number, number] | undefined {
    if (call.arguments.some((value) => !ASTUtils.isIdentifier(value) && value.type !== AST_NODE_TYPES.Literal))
        return undefined;
    const { callee, parent } = call;
    if (callee.type === AST_NODE_TYPES.MemberExpression) {
        if (callee.computed || callee.optional) return undefined;
        if (source.getTokenAfter(callee.object)?.value !== '.') return undefined;
        if (!ASTUtils.isIdentifier(callee.object)) return getChainRemoval(call, callee.object, source);
    }
    return getStatementRemoval(parent, source);
}

function getStatementRemoval(parent: TSESTree.Node, source: TSESLint.SourceCode): [number, number] | undefined {
    const statement = parent.type === AST_NODE_TYPES.AwaitExpression ? parent.parent : parent;
    if (statement.type !== AST_NODE_TYPES.ExpressionStatement || !listSiblingStatements(statement).includes(statement))
        return undefined;
    return source.getCommentsInside(statement).length === 0 ? statement.range : undefined;
}

export const noUiTestDebugging = createRule<[], 'debug'>({
    name: 'no-ui-test-debugging',
    meta: {
        defaultOptions: [],
        type: 'problem',
        fixable: 'code',
        docs: {
            level: 'recommended',
            description:
                'Reports debug commands in test-related files: `cy.pause()`, `cy.debug()`, and `.pause()` and `.debug()` on a Cypress chain, Playwright `page.pause()`, and the Testing Library `screen.debug()`, `screen.logTestingPlaygroundURL()`, `debug()` from `render()`, `prettyDOM()`, and `logRoles()`. The fix removes standalone commands and simple links in a Cypress chain when it can keep the surrounding code and comments.',
            why: 'A debug command stops a run to wait for a person or floods the log. Left in a test, it blocks CI or hides the output that matters.',
            fix: 'Delete the command before you commit.',
            example: '`cy.get("button").debug().click();` reports `debug`. The fix writes `cy.get("button").click();`.',
        },
        schema: [],
        messages: { debug: 'Remove this debug command from the test.' },
    },
    create(context) {
        if (!isTestRelatedPath(context.filename)) return {};
        return {
            CallExpression(node) {
                if (!isDebugCommand(node.callee, context.sourceCode)) return;
                const removal = getCallRemoval(node, context.sourceCode);
                const reported =
                    node.callee.type === AST_NODE_TYPES.MemberExpression ? node.callee.property : node.callee;
                context.report({
                    node: reported,
                    messageId: 'debug',
                    fix: (fixer) => (removal === undefined ? null : fixer.removeRange(removal)),
                });
            },
        };
    },
});
