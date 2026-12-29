import { createRule } from '../../rule.ts';
import { FUNCTION_NODES } from '../../config/plugin.ts';
import { listChildren } from '../../language/syntax.ts';
import type { FunctionNode } from '../../types/plugin.ts';
import { getLocalFunction } from '../../language/functions.ts';
import type { TestCall, TitleScan } from '../../types/testing.ts';
import { getTestCall, selectFramework } from '../../libraries/testing.ts';
import { ASTUtils, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import { TEST_CALL_FRAMEWORKS, RUNNING_TEST_MODIFIERS } from '../../config/testing.ts';

function getRunningCall(testCall: TestCall | undefined, kind: TestCall['kind']): TestCall | undefined {
    if (testCall?.kind !== kind) return undefined;
    return testCall.modifiers.every((modifier) => RUNNING_TEST_MODIFIERS.has(modifier)) &&
        (kind === 'suite' || testCall.callback !== undefined)
        ? testCall
        : undefined;
}

function checkTitle(call: TSESTree.CallExpression, titles: Map<string, TSESTree.Node>, scan: TitleScan): void {
    const [title] = call.arguments;
    const text = title === undefined ? null : ASTUtils.getStringIfConstant(title);
    if (title === undefined || text === null) return;
    if (titles.has(text)) scan.report(title);
    else titles.set(text, title);
}

function scanFunctionBody(node: TSESTree.Node, titles: Map<string, TSESTree.Node>, scan: TitleScan): void {
    if (node.type === AST_NODE_TYPES.CallExpression) {
        scanCall(node, titles, scan);
        return;
    }
    const children = listChildren(node, scan.source.visitorKeys).filter((child) => !FUNCTION_NODES.has(child.type));
    for (const child of children) scanFunctionBody(child, titles, scan);
}

function scanCall(call: TSESTree.CallExpression, titles: Map<string, TSESTree.Node>, scan: TitleScan): void {
    const testCall = getTestCall(call, scan.source);
    const body = getRunningCall(testCall, 'suite')?.callback?.body;
    if (body !== undefined) scanFunctionBody(body, new Map(), scan);
    if (testCall?.kind === 'suite') return;
    checkCall(call, titles, scan);
    if (getRunningCall(testCall, 'test') !== undefined) return;
    const children = listChildren(call, scan.source.visitorKeys).filter((child) => !FUNCTION_NODES.has(child.type));
    for (const child of children) scanFunctionBody(child, titles, scan);
}

function checkCall(call: TSESTree.CallExpression, titles: Map<string, TSESTree.Node>, scan: TitleScan): void {
    if (getRunningCall(getTestCall(call, scan.source), 'test') !== undefined) {
        checkTitle(call, titles, scan);
        return;
    }
    const body = getLocalFunction(call.callee, scan.source)?.body;
    if (body === undefined || scan.path.has(body)) return;
    scan.path.add(body);
    scanFunctionBody(body, titles, scan);
    scan.path.delete(body);
}

export const noDuplicateTestTitles = createRule<[], 'duplicate'>({
    name: 'no-duplicate-test-titles',
    meta: {
        defaultOptions: [],
        type: 'suggestion',
        docs: {
            level: 'recommended',
            description:
                'Reports a test whose static title repeats the title of an earlier test of the same suite, including the tests that a local function declares when the suite calls it.',
            why: 'Two tests with one title look like one test in a report, so a failure points to the wrong test.',
            fix: 'Give each test of a suite its own title, or delete the copy.',
            example: '`it("adds", a); it("adds", b);` reports `duplicate` on the second title.',
        },
        schema: [],
        messages: { duplicate: 'Rename this test title to make it unique within the suite.' },
    },
    create(context) {
        if (selectFramework(context, TEST_CALL_FRAMEWORKS) === undefined) return {};
        const scan: TitleScan = {
            source: context.sourceCode,
            path: new Set(),
            report: (node) => {
                context.report({ node, messageId: 'duplicate' });
            },
        };
        const frames = new Map<TSESTree.Node, Map<string, TSESTree.Node>>();
        return {
            CallExpression(node) {
                const functions = context.sourceCode
                    .getAncestors(node)
                    .filter((ancestor): ancestor is FunctionNode => FUNCTION_NODES.has(ancestor.type));
                const isSuiteLevel = functions.every(
                    (callback) =>
                        callback.parent.type === AST_NODE_TYPES.CallExpression &&
                        getRunningCall(getTestCall(callback.parent, context.sourceCode), 'suite')?.callback
                            ?.range[0] === callback.range[0],
                );
                if (!isSuiteLevel) return;
                const suite = functions.at(-1) ?? context.sourceCode.ast;
                const titles = frames.get(suite) ?? new Map<string, TSESTree.Node>();
                frames.set(suite, titles);
                checkCall(node, titles, scan);
            },
        };
    },
});
