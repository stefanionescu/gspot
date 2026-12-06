import { ruleTester, typedRuleTester } from '#tests/setup/eslint/rule-tester.ts';
import { requireReduceInitialValue } from '#eslint-plugin/rules/collections/require-reduce-initial-value.ts';

ruleTester.run('require-reduce-initial-value', requireReduceInitialValue, {
    valid: [
        'const prices = [1, 2]; prices.reduce((sum, price) => sum + price, 0);',
        'prices.reduce((sum, price) => sum + price);',
        '[1, 2].map((price) => price * 2);',
    ],
    invalid: [
        { code: '[1, 2].reduce((sum, price) => sum + price);', errors: [{ messageId: 'initial' }] },
        {
            code: 'const prices = [1, 2]; prices.reduce((sum, price) => sum + price);',
            errors: [{ messageId: 'initial' }],
        },
    ],
});

typedRuleTester.run('require-reduce-initial-value with types', requireReduceInitialValue, {
    valid: ['declare const totals: { reduce(callback: (a: number) => number): number }; totals.reduce((sum) => sum);'],
    invalid: [
        {
            code: 'declare const prices: number[]; prices.reduce((sum, price) => sum + price);',
            errors: [{ messageId: 'initial' }],
        },
    ],
});
