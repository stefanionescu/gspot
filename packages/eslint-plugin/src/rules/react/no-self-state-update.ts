import { createRule } from '../../rule.ts';
import { getStateHook } from '../../libraries/react.ts';
import type { TSESTree } from '@typescript-eslint/utils';

export const noSelfStateUpdate = createRule<[], 'useless'>({
    name: 'no-self-state-update',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'Reports a call of a React `useState` setter whose only argument is the state variable of the same `useState` call.',
            why: 'Setting the state to the value it already holds changes nothing. The call usually stands where another value was meant.',
            fix: 'Pass the new value, or delete the call.',
            example:
                '`const [count, setCount] = useState(0); setCount(count);` reports `useless`. Write `setCount(count + 1)`.',
        },
        schema: [],
        messages: { useless: 'Change the argument of this setter so it does not pass its own state variable.' },
    },
    create(context) {
        const source = context.sourceCode;
        return {
            'CallExpression[callee.type="Identifier"][arguments.length=1][arguments.0.type="Identifier"]': function (
                call: TSESTree.CallExpression & { callee: TSESTree.Identifier; arguments: [TSESTree.Identifier] },
            ) {
                const hook = getStateHook(call.callee, source);
                const [argument] = call.arguments;
                const value = getStateHook(argument, source);
                if (hook !== undefined && hook.name === hook.setter && value?.name === hook.value)
                    context.report({ node: call, messageId: 'useless' });
            },
        };
    },
});
