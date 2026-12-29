import { createRule } from '../../rule.ts';
import type { FunctionNode } from '../../types/plugin.ts';
import { readPackageFacts } from '../../language/packages.ts';
import type { TestCall, SkipFramework } from '../../types/testing.ts';
import { getLiteralValue, getOptionProperties } from '../../language/expressions.ts';
import { SKIP_FRAMEWORKS, EXPLANATION_LETTER, SKIPPED_TEST_CALLS } from '../../config/testing.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

import {
    getTestCall,
    selectFramework,
    isFrameworkModule,
    isPlaywrightSuite,
    isFrameworkImported,
} from '../../libraries/testing.ts';

function isSkippedCall(call: TSESTree.CallExpression, framework: SkipFramework): boolean {
    const { callee } = call;
    const names: { skipped: readonly string[]; disabled: readonly string[] } = SKIPPED_TEST_CALLS[framework];
    if (callee.type === AST_NODE_TYPES.Identifier) return names.disabled.includes(callee.name);
    if (callee.type !== AST_NODE_TYPES.MemberExpression || ASTUtils.getPropertyName(callee) !== 'skip') return false;
    const name = callee.object.type === AST_NODE_TYPES.Identifier ? callee.object.name : '';
    if (framework !== 'playwright') return names.skipped.includes(name);
    const title = call.arguments.map((argument) => (argument.type === AST_NODE_TYPES.Literal ? argument.value : null));
    return typeof title[0] === 'string' && (name === 'test' || isPlaywrightSuite(callee.object));
}

function getNodeTest(call: TSESTree.CallExpression, source: TSESLint.SourceCode): TestCall | undefined {
    const testCall = getTestCall(call, source);
    const isNodeTest = testCall?.module === undefined || isFrameworkModule(testCall.module, ['nodeTest']);
    const isCalledByName = call.callee.type === AST_NODE_TYPES.Identifier && testCall?.name === 'test' && isNodeTest;
    return isCalledByName ? testCall : undefined;
}

function isSilentSkip(member: TSESTree.Node): boolean {
    if (member.type !== AST_NODE_TYPES.MemberExpression || member.parent.type !== AST_NODE_TYPES.CallExpression)
        return false;
    const call = member.parent;
    const [reason] = call.arguments;
    const isSilent = reason === undefined || ASTUtils.getStringIfConstant(reason) === '';
    return isSilent && call.callee === member && ASTUtils.getPropertyName(member) === 'skip';
}

function findSilentSkip(callback: FunctionNode, source: TSESLint.SourceCode): TSESTree.Node | undefined {
    const [parameter] = callback.params;
    const variable =
        parameter?.type === AST_NODE_TYPES.Identifier
            ? ASTUtils.findVariable(source.getScope(callback), parameter)
            : null;
    const members = (variable?.references ?? []).map(({ identifier }) => identifier.parent);
    return members.find((member) => isSilentSkip(member));
}

export const noUnexplainedTestSkips = createRule<[], 'skipped'>({
    name: 'no-unexplained-test-skips',
    meta: {
        defaultOptions: [],
        type: 'suggestion',
        docs: {
            level: 'recommended',
            description:
                'Reports a skipped test or suite, such as `it.skip` or `xdescribe`, with no comment that gives a reason on the line above, on its line, or on the line below.',
            why: 'A skipped test stops checking its code. Without a reason, nobody knows when to turn it back on or whether to delete it.',
            fix: 'Delete the test, fix it so it runs, or write the reason in a comment next to it.',
            example:
                '`it.skip("adds", run)` reports `skipped`. Add `// Waits for the new tax table.` on the line above, or delete the test.',
        },
        schema: [],
        messages: { skipped: 'Remove this skipped test, or explain in a comment why it is skipped.' },
    },
    create(context) {
        const framework =
            SKIP_FRAMEWORKS.find((each) => isFrameworkImported(context, [each])) ??
            selectFramework(context, SKIP_FRAMEWORKS) ??
            (readPackageFacts(context).manifests > 0 ? 'nodeTest' : undefined);
        const source = context.sourceCode;
        if (framework === 'nodeTest')
            return {
                'CallExpression[arguments.length=2]': function (call: TSESTree.CallExpression) {
                    const callback = getNodeTest(call, source)?.callback;
                    const isLast = callback !== undefined && callback === call.arguments[1];
                    const skip = isLast ? findSilentSkip(callback, source) : undefined;
                    if (skip !== undefined) context.report({ node: skip, messageId: 'skipped' });
                },
                'CallExpression[arguments.length=3]': function (call: TSESTree.CallExpression) {
                    const options = getNodeTest(call, source) && call.arguments[1];
                    const skip = getOptionProperties(options, source).get('skip');
                    const value = getLiteralValue(skip?.value, source);
                    if (skip !== undefined && (value === true || value === ''))
                        context.report({ node: skip, messageId: 'skipped' });
                },
            };
        if (framework === undefined) return {};
        return {
            CallExpression(node) {
                if (!isSkippedCall(node, framework)) return;
                const isExplained = source
                    .getAllComments()
                    .some(
                        ({ loc, value }) =>
                            Math.abs(loc.end.line - node.loc.start.line) <= 1 && EXPLANATION_LETTER.test(value.trim()),
                    );
                if (!isExplained) context.report({ node: node.callee, messageId: 'skipped' });
            },
        };
    },
});
