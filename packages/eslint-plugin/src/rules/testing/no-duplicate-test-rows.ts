import { createRule } from '../../rule.ts';
import { TABLE_CALL } from '../../config/testing.ts';
import type { TableCall } from '../../types/testing.ts';
import { readTestTable } from '../../libraries/testing.ts';
import { hasSameTokens, unwrapExpression } from '../../language/syntax.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

function isLiteralData(node: TSESTree.Node | null): boolean {
    if (node === null) return false;
    if (node.type === AST_NODE_TYPES.Literal) return !('regex' in node);
    if (node.type === AST_NODE_TYPES.ArrayExpression) return node.elements.every((value) => isLiteralData(value));
    return (
        node.type === AST_NODE_TYPES.ObjectExpression &&
        node.properties.every(
            (entry) =>
                entry.type === AST_NODE_TYPES.Property &&
                entry.kind === 'init' &&
                !entry.computed &&
                isLiteralData(entry.value),
        )
    );
}

function getRowRemoval(row: TSESTree.Node, source: TSESLint.SourceCode): [number, number] | undefined {
    const separator = source.getTokenBefore(row, { includeComments: true });
    if (separator === null || !ASTUtils.isCommaToken(separator)) return undefined;
    const end = source.getTokenAfter(row, { includeComments: true });
    if (end === null || (!ASTUtils.isCommaToken(end) && !ASTUtils.isClosingBracketToken(end))) return undefined;
    if (source.getCommentsInside(row).length > 0) return undefined;
    return [separator.range[0], row.range[1]];
}

function listCopies(rows: TSESTree.ArrayExpression['elements'], source: TSESLint.SourceCode): TSESTree.Node[][] {
    const groups = new Map<TSESTree.Node, TSESTree.Node[]>();
    const values = rows.filter((each): each is TSESTree.Expression => isLiteralData(each));
    for (const row of values) {
        const first = groups.keys().find((each) => hasSameTokens(each, row, source)) ?? row;
        groups.set(first, [...(groups.get(first) ?? []), row]);
    }
    return groups
        .values()
        .map((group) => group.slice(1))
        .filter((copies) => copies.length > 0)
        .toArray();
}

export const noDuplicateTestRows = createRule<[], 'duplicate'>({
    name: 'no-duplicate-test-rows',
    meta: {
        defaultOptions: [],
        type: 'suggestion',
        fixable: 'code',
        docs: {
            level: 'recommended',
            description:
                'Reports a literal row of a parameterized Bun, Jest, or Vitest test or suite that repeats an earlier row of the same array literal, token for token. The fix deletes copies when the surrounding separators and comments can stay intact.',
            why: 'A repeated row runs the same case twice. It costs time and suggests a case that someone meant to write and did not.',
            fix: 'Delete the copy, or change it to the case it was meant to test.',
            example: '`test.each([1, 2, 1])("adds %d", run)` reports `duplicate` on the second `1`.',
        },
        schema: [],
        messages: { duplicate: 'Remove this duplicate test case.' },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            [TABLE_CALL](node: TableCall) {
                const table = readTestTable(node, context);
                if (table === undefined) return;
                const value = unwrapExpression(table);
                if (value.type !== AST_NODE_TYPES.ArrayExpression) return;
                const groups = listCopies(value.elements, source);
                const hasHoles = value.elements.includes(null);
                for (const copies of groups) {
                    const removals = copies.map((row) => getRowRemoval(row, source));
                    context.report({
                        node: copies[0] ?? node,
                        messageId: 'duplicate',
                        fix: (fixer) =>
                            !hasHoles && removals.every((range) => range !== undefined)
                                ? removals.map((range) => fixer.removeRange(range))
                                : null,
                    });
                }
            },
        };
    },
});
