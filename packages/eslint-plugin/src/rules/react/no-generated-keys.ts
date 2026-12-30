import { createRule } from '../../rule.ts';
import { VOLATILE_CALLS } from '../../config/plugin.ts';
import { listBodyNodes } from '../../language/syntax.ts';
import { type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

export const noGeneratedKeys = createRule<[], 'generated'>({
    name: 'no-generated-keys',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'A JSX `key` must stay stable across renders. This rule flags `Math.random()`, `Date.now()`, and `performance.now()` in keys, including inside templates, sums, `String()`, or `.toString()`.',
            why: 'A key that changes on each render makes React drop and rebuild the element, which loses its state and focus and slows every render.',
            fix: 'Use a stable value that identifies the element, such as the id of the record it shows.',
            example: '`<Row key={Math.random()} />` reports `generated`. Write `<Row key={row.id} />`.',
        },
        schema: [],
        messages: { generated: 'Do not use generated values for keys of React list components.' },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            'JSXAttribute[name.name="key"] > JSXExpressionContainer.value': function (
                node: TSESTree.JSXExpressionContainer,
            ) {
                const { expression } = node;
                const isGenerated = listBodyNodes(expression, source).some(
                    (each) =>
                        each.type === AST_NODE_TYPES.CallExpression && VOLATILE_CALLS.has(source.getText(each.callee)),
                );
                if (isGenerated) context.report({ node: expression, messageId: 'generated' });
            },
        };
    },
});
