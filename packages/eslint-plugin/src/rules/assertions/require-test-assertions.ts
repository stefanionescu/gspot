import { createRule } from '../../rule.ts';
import { getTypes } from '../../language/checker.ts';
import { listChildren } from '../../language/syntax.ts';
import type { TypeReader } from '../../types/plugin.ts';
import { findFunction } from '../../language/functions.ts';
import type { CompilerNode, AssertionSearch } from '../../types/assertions.ts';
import { getAssertionStyles, detectAssertionKind } from '../../libraries/assertions.ts';
import { getCalleeChain, selectFramework, isFrameworkImported } from '../../libraries/testing.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

import {
    CHAI_TERMINALS,
    DONE_CALLBACKS,
    ASSERTION_CALLEE,
    HTTP_EXPECTATIONS,
    CHECKED_TEST_NAMES,
    ASSERTION_CALLBACKS,
    EVIDENCE_FRAMEWORKS,
    HTTP_TESTING_MODULE,
    CHECKED_TEST_MODIFIERS,
    CHECKED_TEST_FRAMEWORKS,
} from '../../config/assertions/evidence.ts';

/**
Get the callback of a test that the rule checks. The callee name decides, so a test fixture that `test.extend` builds
and the `test` of uvu count too. A member such as `step` or `describe` makes the call something other than a test.
*/
function getCheckedTestCallback(call: TSESTree.CallExpression) {
    const chain = getCalleeChain(call.callee);
    const callback = call.arguments.at(1);
    const isTest =
        chain !== undefined &&
        CHECKED_TEST_NAMES.has(chain.base.name) &&
        chain.modifiers.every((modifier) => CHECKED_TEST_MODIFIERS.has(modifier));
    return isTest && callback !== undefined && ASTUtils.isFunction(callback) ? callback : undefined;
}

function getDoneUses(
    callback: TSESTree.Node,
    source: TSESLint.SourceCode,
    doneUses: ReadonlySet<TSESTree.Node>,
): Set<TSESTree.Node> {
    const [done] = source.getDeclaredVariables(callback);
    const used = new Set<TSESTree.Node>();
    if (!ASTUtils.isFunction(callback) || callback.params[0]?.type !== AST_NODE_TYPES.Identifier || done === undefined)
        return used;
    for (const { identifier } of done.references) if (doneUses.has(identifier)) used.add(identifier);
    return used;
}

function isHttpExpectation(call: TSESTree.CallExpression, types: TypeReader | undefined): boolean {
    const { callee } = call;
    const method = callee.type === AST_NODE_TYPES.MemberExpression ? ASTUtils.getPropertyName(callee) : null;
    const declaration = types?.get(callee).getCallSignatures().at(0)?.getDeclaration();
    const file = declaration?.getSourceFile().fileName ?? '';
    return HTTP_EXPECTATIONS.has(method) && file.includes(HTTP_TESTING_MODULE);
}

function hasImportedAssertion(call: TSESTree.CallExpression, types: TypeReader): boolean {
    const declaration = types.get(call.callee).getCallSignatures().at(0)?.getDeclaration();
    if (declaration === undefined || !('body' in declaration) || declaration.body === undefined) return false;
    if (types.program.isSourceFileDefaultLibrary(declaration.getSourceFile())) return false;
    // Compare the compiler's call kind with a known call from the same parser. Only inspect the callee of a real call.
    const kind = types.map.get(call).kind;
    function visit(node: CompilerNode): true | undefined {
        if ('parameters' in node) return undefined;
        if (node.kind === kind && ASSERTION_CALLEE.test(node.getChildAt(0).getText())) return true;
        return node.forEachChild(visit);
    }
    return visit(declaration.body) === true;
}

function hasCalleeAssertion(call: TSESTree.CallExpression, search: AssertionSearch): boolean {
    const { callee } = call;
    const body = findFunction(callee, search.source)?.body;
    if (body !== undefined) return hasAssertion(body, search);
    let method: string | null = null;
    if (callee.type === AST_NODE_TYPES.MemberExpression) method = ASTUtils.getPropertyName(callee);
    else if (ASTUtils.isIdentifier(callee)) method = callee.name;
    if (
        ASSERTION_CALLBACKS.has(method) &&
        call.arguments.some((argument) => {
            const callback = findFunction(argument, search.source);
            return callback !== undefined && hasAssertion(callback.body, search);
        })
    )
        return true;
    return search.types !== undefined && hasImportedAssertion(call, search.types);
}

function getChainEnd(member: TSESTree.MemberExpression): TSESTree.MemberExpression | undefined {
    let top = member;
    while (top.parent.type === AST_NODE_TYPES.MemberExpression && top.parent.object === top && !top.parent.computed)
        top = top.parent;
    return top === member ? undefined : top;
}

function isChaiPropertyAssertion(node: TSESTree.Node): boolean {
    const top =
        node.type === AST_NODE_TYPES.MemberExpression && ASTUtils.getPropertyName(node) === 'should'
            ? getChainEnd(node)
            : undefined;
    const isCall = top?.parent.type === AST_NODE_TYPES.CallExpression && top.parent.callee === top;
    return top !== undefined && (isCall || CHAI_TERMINALS.has(ASTUtils.getPropertyName(top)));
}

function isEvidence(node: TSESTree.Node, search: AssertionSearch): boolean {
    if (node.type !== AST_NODE_TYPES.CallExpression) return isChaiPropertyAssertion(node);
    const isAssertion = detectAssertionKind(node, search.context) !== undefined;
    return isAssertion || isHttpExpectation(node, search.types) || hasCalleeAssertion(node, search);
}

function listLogicalOperands(node: TSESTree.LogicalExpression, source: TSESLint.SourceCode): TSESTree.Node[] {
    const left = ASTUtils.getStaticValue(node.left, source.getScope(node));
    const both = [node.left, node.right];
    if (left === null) return both;
    const isTruthy = Boolean(left.value);
    switch (node.operator) {
        case '&&': {
            return isTruthy ? both : [node.left];
        }
        case '||': {
            return isTruthy ? [node.left] : both;
        }
        case '??': {
            return left.value === null || left.value === undefined ? both : [node.left];
        }
    }
}

function listBranchNodes(
    node: TSESTree.IfStatement | TSESTree.ConditionalExpression,
    source: TSESLint.SourceCode,
): TSESTree.Node[] {
    const test = ASTUtils.getStaticValue(node.test, source.getScope(node));
    if (test === null) return listChildren(node, source.visitorKeys);
    const isTruthy = Boolean(test.value);
    const branch = isTruthy ? node.consequent : node.alternate;
    return branch === null ? [node.test] : [node.test, branch];
}

function listLoopNodes(
    node: TSESTree.WhileStatement | TSESTree.ForStatement,
    source: TSESLint.SourceCode,
): TSESTree.Node[] {
    const children = listChildren(node, source.visitorKeys);
    if (node.test === null) return children;
    const test = ASTUtils.getStaticValue(node.test, source.getScope(node));
    if (test === null || Boolean(test.value)) return children;
    return children.filter(
        (child) => child !== node.body && (node.type !== AST_NODE_TYPES.ForStatement || child !== node.update),
    );
}

function listReachableNodes(node: TSESTree.Node, source: TSESLint.SourceCode): TSESTree.Node[] {
    switch (node.type) {
        case AST_NODE_TYPES.IfStatement:
        case AST_NODE_TYPES.ConditionalExpression: {
            return listBranchNodes(node, source);
        }
        case AST_NODE_TYPES.LogicalExpression: {
            return listLogicalOperands(node, source);
        }
        case AST_NODE_TYPES.WhileStatement:
        case AST_NODE_TYPES.ForStatement: {
            return listLoopNodes(node, source);
        }
        case AST_NODE_TYPES.BlockStatement: {
            const stop = node.body.findIndex(
                (child) =>
                    child.type === AST_NODE_TYPES.ReturnStatement || child.type === AST_NODE_TYPES.ThrowStatement,
            );
            return stop === -1 ? node.body : node.body.slice(0, stop + 1);
        }
        default: {
            return listChildren(node, source.visitorKeys);
        }
    }
}

function hasAssertion(node: TSESTree.Node, search: AssertionSearch): boolean {
    if (ASTUtils.isFunction(node)) return false;
    const cached = search.visited.get(node);
    if (cached !== undefined) return cached;
    search.visited.set(node, false);
    const isFound =
        search.done.has(node) ||
        isEvidence(node, search) ||
        listReachableNodes(node, search.source).some((child) => hasAssertion(child, search));
    search.visited.set(node, isFound);
    return isFound;
}

export const requireTestAssertions = createRule<[], 'missing'>({
    name: 'require-test-assertions',
    meta: {
        defaultOptions: [],
        type: 'problem',
        docs: {
            level: 'recommended',
            description:
                'Each `it`, `specify`, or `test` callback needs an assertion the rule can find. The rule follows local calls and common callbacks and skips branches that are always false. Type information lets it inspect direct assertion calls in imported helpers. It cannot prove which assertions run at runtime.',
            why: 'A test without an assertion passes whatever the code does, so it checks only that the code does not throw.',
            fix: 'Assert the result of the code under test.',
            example:
                '`it("saves", () => { save(item); })` reports `missing`. Add `expect(load(item.id)).to.deep.equal(item)`.',
        },
        schema: [],
        messages: { missing: 'Add at least one assertion to this test.' },
    },
    create(context) {
        const source = context.sourceCode;
        const doneUses = new Set<TSESTree.Node>();
        const hasTests = selectFramework(context, CHECKED_TEST_FRAMEWORKS) !== undefined;
        const types = getTypes(context);
        // A file can assert when it imports a module that asserts, or when the `expect` of its framework is a global
        // that counts as an assertion. A package.json file that lists only a library, such as Vitest with its globals
        // or chai, does not count, because its global `expect` is not known to assert.
        if (
            !hasTests ||
            (!isFrameworkImported(context, EVIDENCE_FRAMEWORKS) && !getAssertionStyles(context).globalExpect)
        )
            return {};
        return {
            [DONE_CALLBACKS]: (identifier: TSESTree.Identifier) => doneUses.add(identifier),
            'CallExpression:exit': function (call: TSESTree.CallExpression) {
                const callback = getCheckedTestCallback(call);
                if (callback === undefined) return;
                const done = getDoneUses(callback, source, doneUses);
                const search = { context, source, types, done, visited: new Map<TSESTree.Node, boolean>() };
                if (!hasAssertion(callback.body, search)) context.report({ node: call.callee, messageId: 'missing' });
            },
        };
    },
});
