import { createRule } from '../../rule.ts';
import type { FileContext } from '../../types/plugin.ts';
import type { PlacementState } from '../../types/assertions.ts';
import { getTestCall, isFrameworkImported } from '../../libraries/testing.ts';
import { getAssertionStyles, detectAssertionKind } from '../../libraries/assertions.ts';
import { STATEMENT_LINKS, EVIDENCE_FRAMEWORKS } from '../../config/assertions/evidence.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

function isStatementLink(parent: TSESTree.Node, child: TSESTree.Node): boolean {
    const isReceiver = parent.type === AST_NODE_TYPES.MemberExpression && parent.object === child;
    const isCallee = parent.type === AST_NODE_TYPES.CallExpression && parent.callee === child;
    return STATEMENT_LINKS.has(parent.type) || isReceiver || isCallee;
}

function getStatement(call: TSESTree.CallExpression): TSESTree.ExpressionStatement | undefined {
    let child: TSESTree.Node = call;
    let parent: TSESTree.Node | undefined = call.parent;
    while (parent !== undefined && isStatementLink(parent, child)) {
        child = parent;
        parent = parent.parent;
    }
    return parent?.type === AST_NODE_TYPES.ExpressionStatement ? parent : undefined;
}

function getPlacement(node: TSESTree.Node, source: TSESLint.SourceCode): 'top' | 'suite' | 'function' {
    const enclosing = source.getAncestors(node).findLast((ancestor) => ASTUtils.isFunction(ancestor));
    if (enclosing === undefined) return 'top';
    const { parent } = enclosing;
    const test = parent.type === AST_NODE_TYPES.CallExpression ? getTestCall(parent, source) : undefined;
    return test?.kind === 'suite' ? 'suite' : 'function';
}

function trackAssertion(call: TSESTree.CallExpression, context: FileContext, state: PlacementState): void {
    const kind = detectAssertionKind(call, context);
    const statement = kind === undefined || kind === 'type' ? undefined : getStatement(call);
    if (statement === undefined) return;
    const placement = getPlacement(call, context.sourceCode);
    if (placement === 'suite') state.reported.add(statement);
    else if (placement === 'top')
        state.topLevel.set(statement, state.topLevel.get(statement) === true || kind === 'script');
}

export const noMisplacedAssertions = createRule<[], 'misplaced'>({
    name: 'no-misplaced-assertions',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'Assertions belong inside test cases. This rule flags assertions that run directly in a suite callback such as `describe` or at the top of a file that declares tests.',
            why: 'A suite callback runs while the runner collects the tests, and the top of a file runs when the runner loads it, so a failure there aborts the whole file instead of failing one test, or runs before the setup that the tests need.',
            fix: 'Move the assertion into a test, or into a hook such as `beforeEach`.',
            example:
                '`describe("cart", () => { expect(cart.items).toHaveLength(0); })` reports `misplaced`. Move the assertion into an `it` callback.',
        },
        schema: [],
        messages: { misplaced: 'Move this assertion into a test or a lifecycle hook.' },
    },
    create(context) {
        const source = context.sourceCode;
        // A file can assert when it imports a module that asserts, or when the `expect` of its framework is a global
        // that counts as an assertion. A package.json file that lists only a library, such as Vitest with its globals
        // or chai, does not count, because its global `expect` is not known to assert.
        if (!isFrameworkImported(context, EVIDENCE_FRAMEWORKS) && !getAssertionStyles(context).globalExpect) return {};
        const state: PlacementState = { reported: new Set(), topLevel: new Map(), hasTests: false };
        return {
            CallExpression(node) {
                const test = getTestCall(node, source);
                state.hasTests ||= test !== undefined && test.kind !== 'hook';
                trackAssertion(node, context, state);
            },
            'Program:exit': function () {
                for (const [statement, isScript] of state.topLevel)
                    if (!isScript || state.hasTests) state.reported.add(statement);
                for (const statement of state.reported) context.report({ node: statement, messageId: 'misplaced' });
            },
        };
    },
});
