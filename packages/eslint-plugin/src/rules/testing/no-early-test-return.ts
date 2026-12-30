import { createRule } from '../../rule.ts';
import type { TestCall, EarlyReturnFramework } from '../../types/testing.ts';
import { type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { getTestCall, selectFramework, isFrameworkModule, isFrameworkImported } from '../../libraries/testing.ts';

import {
    EARLY_RETURN_GUARD,
    EARLY_RETURN_MODIFIERS,
    EARLY_RETURN_FRAMEWORKS,
    EARLY_RETURN_OFF_FRAMEWORKS,
} from '../../config/testing.ts';

function getRunningTest(
    call: TSESTree.CallExpression,
    source: TSESLint.SourceCode,
    framework: EarlyReturnFramework,
): TestCall | undefined {
    const testCall = getTestCall(call, source);
    const isFramework = framework !== 'playwright' || isFrameworkModule(testCall?.module, ['playwright']);
    if (testCall?.kind !== 'test' || !isFramework) return undefined;
    const isRunning = testCall.modifiers.every((modifier) => EARLY_RETURN_MODIFIERS[framework].has(modifier));
    return isRunning && testCall.callback === call.arguments.at(-1) ? testCall : undefined;
}

export const noEarlyTestReturn = createRule<[], EarlyReturnFramework>({
    name: 'no-early-test-return',
    meta: {
        defaultOptions: [],
        type: 'suggestion',
        docs: {
            level: 'recommended',
            description:
                'This rule flags tests that start with `if (condition) return;` and continue with more statements. It checks Mocha, Vitest, Playwright, `node:test`, and Bun files.',
            why: 'A test that returns early passes without checking anything, and the report counts it as passed instead of skipped.',
            fix: "Skip the test through the framework, so the report shows it as skipped: `this.skip()` in Mocha, the context's `skip()` in Vitest and node:test, `test.skip(condition)` in Playwright, and `test.skipIf(condition)` in Bun.",
            example:
                '`it("pays", function () { if (!ready) return; pay(); })` reports `mocha`. Write `if (!ready) { this.skip(); }`.',
        },
        schema: [],
        messages: {
            mocha: 'Call `this.skip()` instead of returning early.',
            vitest: "Call the test context's `skip()` instead of returning early.",
            playwright: 'Call `test.skip(condition)` instead of returning early.',
            nodeTest: "Call the test context's `skip()` before returning early.",
            bun: 'Move the condition to `test.skipIf()` instead of returning early.',
        },
    },
    create(context) {
        const frameworks = [...EARLY_RETURN_FRAMEWORKS, ...EARLY_RETURN_OFF_FRAMEWORKS];
        const selected =
            frameworks.find((each) => isFrameworkImported(context, [each])) ?? selectFramework(context, frameworks);
        const framework = EARLY_RETURN_FRAMEWORKS.find((each) => each === selected);
        if (framework === undefined) return {};
        return {
            [EARLY_RETURN_GUARD](guard: TSESTree.IfStatement) {
                const callback = guard.parent.parent;
                const call = callback?.parent;
                if (
                    call?.type !== AST_NODE_TYPES.CallExpression ||
                    getRunningTest(call, context.sourceCode, framework)?.callback !== callback
                )
                    return;
                const { consequent } = guard;
                const early = consequent.type === AST_NODE_TYPES.BlockStatement ? consequent.body[0] : consequent;
                context.report({ node: early ?? guard, messageId: framework });
            },
        };
    },
});
