import { ruleTester } from '#tests/setup/eslint/rule-tester.ts';
import { noAmbiguousAnchors } from '#eslint-plugin/rules/regex/no-ambiguous-anchors.ts';

ruleTester.run('no-ambiguous-anchors', noAmbiguousAnchors, {
    valid: ['new RegExp("[");', 'RegExp("x", "zz");', String.raw`/^\s+|\s+$/gu;`, '/a|^b|c$/u;'],
    invalid: [
        { code: '/^a|b|c$/u;', errors: [{ messageId: 'anchors' }] },
        { code: '/^a|b/u;', errors: [{ messageId: 'anchors' }] },
        { code: 'new RegExp("a|b$");', errors: [{ messageId: 'anchors' }] },
    ],
});
