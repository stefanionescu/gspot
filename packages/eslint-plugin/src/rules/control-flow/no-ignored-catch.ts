import { createRule } from '../../rule.ts';
import { COMPLEX_TRY_STATEMENTS } from '../../config/control-flow.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

function hasComplexTryBody(node: TSESTree.CatchClause): boolean {
    const [first, ...remaining] = node.parent.block.body;
    if (first === undefined || remaining.length > 0) return true;
    let statement = first;
    while (statement.type === AST_NODE_TYPES.LabeledStatement) statement = statement.body;
    return COMPLEX_TRY_STATEMENTS.test(statement.type);
}

function hasUnusedParameter(node: TSESTree.CatchClause, source: TSESLint.SourceCode): boolean {
    if (node.param === null) return true;
    if (node.param.type !== AST_NODE_TYPES.Identifier) return false;
    return ASTUtils.findVariable(source.getScope(node), node.param)?.references.length === 0;
}

export const noIgnoredCatch = createRule<[], 'exception'>({
    name: 'no-ignored-catch',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule reports a `catch` clause that discards the exception when the `try` body contains several statements, a block, a loop, or a `switch`.',
            why: 'Discarding exceptions from a larger operation can hide which step failed and leave incomplete work.',
            fix: 'Handle or rethrow the exception, narrow the try body, or document why an empty catch intentionally ignores it.',
            example: '`try { load(); save(); } catch { cleanup(); }` reports `exception`.',
        },
        schema: [],
        messages: {
            exception: 'Handle this exception, narrow the try body, or explain why an empty catch ignores it.',
        },
    },
    create(context) {
        return {
            CatchClause: (node) => {
                if (!hasUnusedParameter(node, context.sourceCode) || !hasComplexTryBody(node)) return;
                if (
                    node.body.body.length === 0 &&
                    context.sourceCode.getCommentsInside(node.body).some((comment) => comment.value.trim().length > 0)
                )
                    return;
                context.report({ node, messageId: 'exception' });
            },
        };
    },
});
