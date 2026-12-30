import { createRule } from '../../rule.ts';
import type { TSESTree } from '@typescript-eslint/utils';
import { getLiteralValue } from '../../language/expressions.ts';
import { listImportedModules } from '../../language/modules.ts';
import { hasEnclosingTestCall } from '../../libraries/testing.ts';
import { MOCHA_CONSTRUCTS, MAXIMUM_TIMER_DELAY } from '../../config/testing.ts';

export const noOverflowingTestTimeout = createRule<[], 'overflow'>({
    name: 'no-overflowing-test-timeout',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'In files that import Chai, this rule flags numeric `this.timeout(value)` arguments above 2147483647 inside a Mocha suite, test, or hook.',
            why: 'A timeout above 2147483647 milliseconds can overflow and cause the test to fail immediately.',
            fix: 'Pass 0 to turn the timeout off, or pass a value of 2147483647 or less.',
            example: '`this.timeout(3000000000)` reports `overflow`. Write `this.timeout(0)` to turn the timeout off.',
        },
        schema: [],
        messages: {
            overflow: 'Set this timeout to 0 to turn it off, or use a value lower than 2147483648.',
        },
    },
    create(context) {
        const source = context.sourceCode;
        if (!listImportedModules(source).has('chai')) return {};
        return {
            'CallExpression[callee.object.type="ThisExpression"][callee.property.name="timeout"]': function (
                call: TSESTree.CallExpression,
            ) {
                const value = getLiteralValue(call.arguments[0], source);
                if (
                    typeof value === 'number' &&
                    value > MAXIMUM_TIMER_DELAY &&
                    hasEnclosingTestCall(call, source, ({ name }) => MOCHA_CONSTRUCTS.has(name))
                )
                    context.report({ node: call.arguments[0] ?? call, messageId: 'overflow' });
            },
        };
    },
});
