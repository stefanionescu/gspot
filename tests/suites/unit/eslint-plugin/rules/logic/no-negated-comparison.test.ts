import { ruleTester } from '#tests/setup/eslint/rule-tester.ts';
import { noNegatedComparison } from '#eslint-plugin/rules/logic/no-negated-comparison.ts';

ruleTester.run('no-negated-comparison', noNegatedComparison, {
    valid: ['!(first + second);', 'typeof (first === second);'],
    invalid: [{ code: '!(first === second);', errors: [{ messageId: 'comparison' }] }],
});
