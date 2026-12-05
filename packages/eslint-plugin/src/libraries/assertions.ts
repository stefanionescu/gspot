import type { FileContext } from '../types/plugin.ts';
import { getModuleName } from '../language/modules.ts';
import { isCallOf, getMemberRoot } from '../language/syntax.ts';
import { isCypressChain, selectFramework, isFrameworkImported } from './testing.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';

import type {
    Assertion,
    ChaiChain,
    ExpectCall,
    AssertionKind,
    AssertionChecks,
    AssertionStyles,
} from '../types/assertions.ts';
import {
    EXPECT_SETUP,
    GLOBAL_EXPECTS,
    NODE_TEST_NAME,
    TYPE_ASSERTION,
    RUNNER_ASSERTION,
    PLAYWRIGHT_EXPECT,
    SCRIPT_ASSERTIONS,
    EVIDENCE_FRAMEWORKS,
    GLOBAL_EXPECT_FRAMEWORKS,
} from '../config/assertions/evidence.ts';
import {
    EXPECT_STYLES,
    CHAI_ASSERTION,
    NODE_ASSERTION,
    CHAI_FRAMEWORKS,
    ASSERT_FUNCTION,
    CHAI_PREDICATES,
    CHAI_COMPARISONS,
    EXPECT_PREDICATES,
    CHAI_ASSERT_CHECKS,
    CYPRESS_ASSERTIONS,
    EXPECT_COMPARISONS,
    NODE_ASSERT_CHECKS,
} from '../config/assertions/styles.ts';

const styleCache = new WeakMap<TSESLint.SourceCode, AssertionStyles>();
const chaiAssertChecks = new Map<string, AssertionChecks>(
    CHAI_ASSERT_CHECKS.map(([name, checks]) => [name, { style: 'chai-assert', ...checks }]),
);
const nodeAssertChecks = new Map<string, AssertionChecks>(
    NODE_ASSERT_CHECKS.map(([name, checks]) => [name, { style: 'node-assert', ...checks }]),
);

function readAssertionStyles(context: FileContext): AssertionStyles {
    const cached = styleCache.get(context.sourceCode);
    if (cached !== undefined) return cached;
    const expect = selectFramework(context, EXPECT_STYLES.keys().toArray());
    const styles = {
        expect: expect === undefined ? undefined : EXPECT_STYLES.get(expect),
        chai: selectFramework(context, CHAI_FRAMEWORKS) !== undefined,
        nodeAssert: selectFramework(context, ['nodeAssert']) !== undefined,
        cypress: selectFramework(context, ['cypress']) !== undefined,
        globalExpect: selectFramework(context, GLOBAL_EXPECT_FRAMEWORKS) !== undefined,
    };
    styleCache.set(context.sourceCode, styles);
    return styles;
}

function getExpectAssertion(node: TSESTree.CallExpression, style: AssertionStyles['expect']): Assertion | undefined {
    const callee = node.callee;
    if (style === undefined || callee.type !== AST_NODE_TYPES.MemberExpression) return undefined;
    const expect = getExpectCall(callee.object);
    if (expect?.call.arguments.length !== 1) return undefined;
    const received = expect.call.arguments.find((argument) => argument.type !== AST_NODE_TYPES.SpreadElement);
    if (received === undefined) return undefined;
    const matcher = ASTUtils.getPropertyName(callee);
    const predicate = node.arguments.length === 0 ? EXPECT_PREDICATES.get(matcher) : undefined;
    const { negated } = expect;
    if (predicate !== undefined)
        return { received, negated, style, kind: 'predicate', predicate, node, report: received };
    const checks = { style, comparison: EXPECT_COMPARISONS.get(matcher), negated };
    return getCheckedCall(node, checks, callee.property, [received, ...node.arguments]);
}

function getChaiPredicate(node: TSESTree.MemberExpression): Assertion | undefined {
    const chain = getChaiChain(node.object);
    const predicate = CHAI_PREDICATES.get(ASTUtils.getPropertyName(node));
    if (chain === undefined || predicate === undefined) return undefined;
    const isNegated = chain.names.includes('not');
    return {
        style: 'chai-bdd',
        kind: 'predicate',
        predicate,
        received: chain.received,
        negated: isNegated,
        node,
        report: chain.received,
    };
}

function getChaiCall(node: TSESTree.CallExpression, styles: AssertionStyles): Assertion | undefined {
    const member = node.callee;
    if (!styles.chai || member.type !== AST_NODE_TYPES.MemberExpression) return undefined;
    const chain = getChaiChain(member.object);
    const comparison = CHAI_COMPARISONS.get(ASTUtils.getPropertyName(member));
    if (chain === undefined || comparison === undefined) return undefined;
    const checks = {
        style: 'chai-bdd' as const,
        comparison: chain.names.includes('deep') ? 'deep' : comparison,
        negated: chain.names.includes('not'),
    };
    return getCheckedCall(node, checks, member.property, [chain.received, ...node.arguments]);
}

function getCypressChecks(chainer: TSESTree.Node | undefined): AssertionChecks | undefined {
    const names =
        chainer?.type === AST_NODE_TYPES.Literal && typeof chainer.value === 'string' ? chainer.value.split('.') : [];
    const comparison = CHAI_COMPARISONS.get(names.at(-1));
    if (comparison === undefined) return undefined;
    return {
        style: 'cypress',
        comparison: names.includes('deep') ? 'deep' : comparison,
        negated: names.includes('not'),
    };
}

function getCypressCall(
    node: TSESTree.CallExpression,
    styles: AssertionStyles,
    source: TSESLint.SourceCode,
): Assertion | undefined {
    const { callee } = node;
    const [chainer, ...values] = node.arguments;
    const isMethod =
        callee.type === AST_NODE_TYPES.MemberExpression && CYPRESS_ASSERTIONS.has(ASTUtils.getPropertyName(callee));
    return isMethod && styles.cypress && values.length === 1 && isCypressChain(callee.object, source)
        ? getCheckedCall(node, getCypressChecks(chainer), callee.property, [callee.object, ...values])
        : undefined;
}

function getCheckedCall(
    node: TSESTree.CallExpression,
    checks: AssertionChecks | undefined,
    report: TSESTree.Node,
    values: readonly TSESTree.CallExpressionArgument[],
): Assertion | undefined {
    const [received, expected] = values.filter(
        (value): value is TSESTree.Expression => value.type !== AST_NODE_TYPES.SpreadElement,
    );
    if (received === undefined || checks === undefined) return undefined;
    const { style, predicate, comparison, negated } = checks;
    if (predicate !== undefined)
        return { style, kind: 'predicate', predicate, received, negated, node, report: received };
    return expected === undefined || comparison === undefined
        ? undefined
        : { style, kind: 'comparison', comparison, received, expected, negated, node, report };
}

function getAssertChecks(name: string, styles: AssertionStyles): AssertionChecks | undefined {
    const method = ASSERT_FUNCTION.test(name) ? 'assert' : name.slice(name.lastIndexOf('.') + 1);
    const chai = styles.chai && CHAI_ASSERTION.test(name) ? chaiAssertChecks.get(method) : undefined;
    const nodeAssert = styles.nodeAssert && NODE_ASSERTION.test(name) ? nodeAssertChecks.get(method) : undefined;
    return chai ?? nodeAssert;
}

function isGlobalExpect(node: TSESTree.CallExpression, source: TSESLint.SourceCode): boolean {
    const root = getMemberRoot(node.callee);
    const callee = root !== node.callee && root.type === AST_NODE_TYPES.CallExpression ? root.callee : undefined;
    const isNamed = callee?.type === AST_NODE_TYPES.Identifier && GLOBAL_EXPECTS.has(callee.name);
    return isNamed || (callee !== undefined && PLAYWRIGHT_EXPECT.test(getModuleName(callee, source) ?? ''));
}

function getAssertReceiver(callee: TSESTree.Node): TSESTree.Identifier | undefined {
    const member = callee.type === AST_NODE_TYPES.MemberExpression ? callee.object : undefined;
    const isAssert = member?.type === AST_NODE_TYPES.MemberExpression && ASTUtils.getPropertyName(member) === 'assert';
    return isAssert && member.object.type === AST_NODE_TYPES.Identifier ? member.object : undefined;
}

function getParameterOwner(node: TSESTree.Identifier, source: TSESLint.SourceCode): TSESTree.Node | undefined {
    const definition = ASTUtils.findVariable(source.getScope(node), node)?.defs.at(0);
    const owner = definition?.node;
    const isFirst =
        owner !== undefined && ASTUtils.isFunction(owner) && owner.params[0]?.range[0] === definition?.name.range[0];
    return isFirst ? owner : undefined;
}

function isNodeTestAssertion(node: TSESTree.CallExpression, source: TSESLint.SourceCode): boolean {
    const receiver = getAssertReceiver(node.callee);
    const test = receiver === undefined ? undefined : getParameterOwner(receiver, source)?.parent;
    return (
        test?.type === AST_NODE_TYPES.CallExpression && NODE_TEST_NAME.test(getModuleName(test.callee, source) ?? '')
    );
}

function isRunnerAssertion(
    node: TSESTree.CallExpression,
    name: string,
    styles: AssertionStyles,
    source: TSESLint.SourceCode,
): boolean {
    const { callee } = node;
    const isRunner = RUNNER_ASSERTION.test(name) && !EXPECT_SETUP.test(name);
    const isCypress =
        styles.cypress &&
        callee.type === AST_NODE_TYPES.MemberExpression &&
        CYPRESS_ASSERTIONS.has(ASTUtils.getPropertyName(callee)) &&
        isCypressChain(callee.object, source);
    return isRunner || isCypress || (styles.globalExpect && isGlobalExpect(node, source));
}

/**
Get the value and the words of the chai chain that ends at a node, such as `expect(value).to.not` or
`value.should.not`. A computed member, or an `expect` call with no value or a spread value, ends no chain, because its
words or its value are unknown.
*/
export function getChaiChain(node: TSESTree.Node): ChaiChain | undefined {
    const names: Array<string | null> = [];
    let value = node;
    while (value.type === AST_NODE_TYPES.MemberExpression && !value.computed) {
        const name = ASTUtils.getPropertyName(value);
        if (name === 'should') return { received: value.object, names };
        names.unshift(name);
        value = value.object;
    }
    const [received] = isCallOf(value, 'expect') ? value.arguments : [];
    return received === undefined || received.type === AST_NODE_TYPES.SpreadElement ? undefined : { received, names };
}

/**
Get the `expect(...)` call at the start of a matcher chain, and whether `.not` follows it.
*/
export function getExpectCall(node: TSESTree.Node): ExpectCall | undefined {
    const isNegated = node.type === AST_NODE_TYPES.MemberExpression && ASTUtils.getPropertyName(node) === 'not';
    const call = isNegated ? node.object : node;
    return isCallOf(call, 'expect') ? { call, negated: isNegated } : undefined;
}

/**
Check whether a file can assert: it imports a module that asserts, or the `expect` of its framework is a global that
counts as an assertion. A package.json file that lists only a library, such as Vitest with its globals or chai, does
not count, because its global `expect` is not known to assert.
*/
export function hasAssertionEvidence(context: FileContext): boolean {
    return isFrameworkImported(context, EVIDENCE_FRAMEWORKS) || readAssertionStyles(context).globalExpect;
}

export function readAssertion(
    node: TSESTree.CallExpression | TSESTree.MemberExpression,
    context: FileContext,
): Assertion | undefined {
    const styles = readAssertionStyles(context);
    if (node.type === AST_NODE_TYPES.MemberExpression) return styles.chai ? getChaiPredicate(node) : undefined;
    const source = context.sourceCode;
    const checks = getAssertChecks(getModuleName(node.callee, source) ?? source.getText(node.callee), styles);
    return (
        getExpectAssertion(node, styles.expect) ??
        getChaiCall(node, styles) ??
        getCypressCall(node, styles, source) ??
        getCheckedCall(node, checks, node.callee, node.arguments)
    );
}

/**
Classify a call that asserts with a test library the file can use. Chai, sinon, supertest, node:assert, node:test, uvu,
and the aws-cdk assertions also assert outside a test runner, so they return `script`. Vitest, Bun, Cypress, and the
`expect` of Jest, Jasmine, and Playwright return `runner`, and a type-level assertion returns `type`.
*/
export function readAssertionKind(node: TSESTree.CallExpression, context: FileContext): AssertionKind | undefined {
    const source = context.sourceCode;
    const styles = readAssertionStyles(context);
    const name = getModuleName(node.callee, source) ?? '';
    const isScript =
        SCRIPT_ASSERTIONS.some((pattern) => pattern.test(name)) ||
        (styles.nodeAssert && NODE_ASSERTION.test(name)) ||
        isNodeTestAssertion(node, source);
    if (TYPE_ASSERTION.test(name)) return 'type';
    if (isScript) return 'script';
    return isRunnerAssertion(node, name, styles, source) ? 'runner' : undefined;
}
