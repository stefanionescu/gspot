import { createRule } from '../../rule.ts';
import { COMPONENT_NAME } from '../../config/react.ts';
import { FUNCTION_NODES } from '../../config/plugin.ts';
import type { StateHook } from '../../types/utilities.ts';
import { getStateHook, isNamedFunction } from '../../libraries/react.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

function isComponentBody(hook: StateHook, node: TSESTree.Node, source: TSESLint.SourceCode): boolean {
    const ancestors = source.getAncestors(node);
    const owner = ancestors.findLast((ancestor) => ASTUtils.isFunction(ancestor));
    const index = owner === undefined ? -1 : ancestors.indexOf(owner);
    const hookOwner = source.getAncestors(hook.call).findLast((ancestor) => ASTUtils.isFunction(ancestor));
    const isOutermost = ancestors
        .slice(0, index)
        .every((ancestor) => !FUNCTION_NODES.has(ancestor.type) || !isNamedFunction(ancestor, COMPONENT_NAME));
    const isConditional = ancestors.slice(index).some((ancestor) => ancestor.type === AST_NODE_TYPES.IfStatement);
    const isComponent = owner !== undefined && hookOwner === owner && isNamedFunction(owner, COMPONENT_NAME);
    return isComponent && isOutermost && !isConditional && hook.call.arguments.length === 1;
}

export const noSetterInComponent = createRule<[], 'setter'>({
    name: 'no-setter-in-component',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'This rule flags a React `useState` setter called directly in the outermost component that declares that state. It skips calls in `if` statements and nested functions. It treats functions whose names do not start with a lowercase letter as components.',
            why: 'Each state change renders the component again, and the body sets the state again on that render, so the component loops until React stops it.',
            fix: 'Set the state in an event handler, an effect, or an attribute callback, or compute the value during the render without state.',
            example:
                '`function Cart() { const [count, setCount] = useState(0); setCount(1); }` reports `setter`. Call `setCount(1)` from an event handler.',
        },
        schema: [],
        messages: { setter: 'Remove this state setter call; call it from an event handler or a JSX attribute.' },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            'CallExpression[callee.type="Identifier"][arguments.length=1]': function (
                call: TSESTree.CallExpression & { callee: TSESTree.Identifier },
            ) {
                const hook = getStateHook(call.callee, source);
                const isSetter = hook !== undefined && hook.name === hook.setter;
                if (isSetter && isComponentBody(hook, call, source))
                    context.report({ node: call.callee, messageId: 'setter' });
            },
        };
    },
});
