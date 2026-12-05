import { isGlobalName } from '../language/variables.ts';
import { readPackageFacts } from '../language/packages.ts';
import type { MemberCall, FileContext } from '../types/plugin.ts';
import { findFunction, findEnclosingFunction } from '../language/functions.ts';
import { getModuleName, getRequiredModule, listImportedModules } from '../language/modules.ts';
import { ASTUtils, type TSESLint, type TSESTree, AST_NODE_TYPES } from '@typescript-eslint/utils';
import type { TestCall, TableCall, TestCallee, TestOrigin, CalleeChain, TestFramework } from '../types/testing.ts';

import {
    CALL_STEP,
    TEST_KINDS,
    TEST_FOLDERS,
    TEST_FRAMEWORKS,
    TABLE_FRAMEWORKS,
    TABLE_TEST_NAMES,
    TEST_FILE_MARKERS,
    PLAYWRIGHT_LOCATOR,
    TEST_FILE_EXTENSIONS,
    TEST_CALL_FRAMEWORKS,
    MARKED_TEST_MODIFIERS,
    PLAYWRIGHT_SUITE_MODES,
    RUNNING_TEST_MODIFIERS,
    TESTING_LIBRARY_MODULES,
} from '../config/testing.ts';

function getImportedOrigin(definition: TSESLint.Scope.Definition): TestOrigin | undefined {
    const { node, parent } = definition;
    const module = parent?.type === AST_NODE_TYPES.ImportDeclaration ? parent.source.value : '';
    if (!isFrameworkModule(module, TEST_CALL_FRAMEWORKS)) return undefined;
    if (node.type === AST_NODE_TYPES.ImportDefaultSpecifier) return { name: 'test', module };
    if (node.type !== AST_NODE_TYPES.ImportSpecifier) return undefined;
    const { imported } = node;
    return { name: imported.type === AST_NODE_TYPES.Identifier ? imported.name : imported.value, module };
}

function getRequiredOrigin(definition: TSESLint.Scope.Definition): TestOrigin | undefined {
    const { node, name } = definition;
    if (node.type !== AST_NODE_TYPES.VariableDeclarator || node.init === null) return undefined;
    const module = getRequiredModule(node.init) ?? '';
    if (!isFrameworkModule(module, TEST_CALL_FRAMEWORKS)) return undefined;
    const member = node.init.type === AST_NODE_TYPES.MemberExpression ? ASTUtils.getPropertyName(node.init) : 'test';
    const key = name.parent.type === AST_NODE_TYPES.Property ? ASTUtils.getPropertyName(name.parent) : member;
    return key === null ? undefined : { name: key, module };
}

function getOrigin(base: TSESTree.Identifier, source: TSESLint.SourceCode): TestOrigin | undefined {
    const variable = ASTUtils.findVariable(source.getScope(base), base);
    const [definition] = variable?.defs ?? [];
    return definition === undefined
        ? { name: base.name, module: undefined }
        : (getImportedOrigin(definition) ?? getRequiredOrigin(definition));
}

function listCalleeSteps(callee: TSESTree.Node): { steps: string[]; base: TSESTree.Node } {
    const steps: string[] = [];
    let node = callee;
    while (node.type === AST_NODE_TYPES.CallExpression || node.type === AST_NODE_TYPES.MemberExpression) {
        if (node.type === AST_NODE_TYPES.CallExpression) {
            steps.push(CALL_STEP);
            node = node.callee;
        } else {
            steps.push(ASTUtils.getPropertyName(node) ?? '');
            node = node.object;
        }
    }
    return { steps, base: node };
}

function isTableTest(call: TestCall | undefined, context: FileContext): call is TestCall {
    const isRunning = call?.modifiers.slice(0, -1).every((modifier) => RUNNING_TEST_MODIFIERS.has(modifier)) === true;
    const isTable = isRunning && TABLE_TEST_NAMES.has(call.name);
    return (
        isTable &&
        (isFrameworkModule(call.module, TABLE_FRAMEWORKS) || selectFramework(context, TABLE_FRAMEWORKS) !== undefined)
    );
}

/**
Check whether a package.json file up to the root lists a dependency of one of `frameworks`.
*/
function isFrameworkListed(context: FileContext, frameworks: readonly TestFramework[]): boolean {
    const listed = readPackageFacts(context).dependencies;
    return TEST_FRAMEWORKS.some(
        ({ framework, dependencies }) =>
            frameworks.includes(framework) && dependencies.some((name) => listed.has(name)),
    );
}

/**
Get the identifier at the base of a callee and the member names after it, as the code writes them, whatever the
identifier holds. A call of `each` without its table call counts as no callee.
*/
export function getCalleeChain(callee: TSESTree.Node): CalleeChain | undefined {
    const { steps, base } = listCalleeSteps(callee);
    const isFactory = steps.some((step, index) => step === 'each' && steps[index - 1] !== CALL_STEP);
    if (isFactory || base.type !== AST_NODE_TYPES.Identifier) return undefined;
    return { base, modifiers: steps.filter((step) => step !== CALL_STEP).toReversed() };
}

/**
Get the callee chain with the origin of its base: a global, or an export of a test framework and its module. A base
that the file defines in another way counts as no callee.
*/
export function getCalleeName(callee: TSESTree.Node, source: TSESLint.SourceCode): TestCallee | undefined {
    const chain = getCalleeChain(callee);
    const origin = chain && getOrigin(chain.base, source);
    return origin && { ...origin, ...chain };
}

/**
Get a call of a test runner: a test case, a suite, or a hook, with its first function argument. The callee names a
global or an export of a test framework. In `test.describe` and in the `test.it` of node:test, the name after `test`
names the construct.
*/
export function getTestCall(node: TSESTree.CallExpression, source: TSESLint.SourceCode): TestCall | undefined {
    const callee = getCalleeName(node.callee, source);
    if (callee === undefined) return undefined;
    const first = callee.modifiers[0] ?? '';
    const isNested = callee.name === 'test' && TEST_KINDS.has(first);
    const name = isNested ? first : callee.name;
    const kind = TEST_KINDS.get(name);
    if (kind === undefined) return undefined;
    const callback = node.arguments.find(
        (argument): argument is NonNullable<TestCall['callback']> =>
            argument.type === AST_NODE_TYPES.FunctionExpression ||
            argument.type === AST_NODE_TYPES.ArrowFunctionExpression,
    );
    return { ...callee, kind, name, callback, modifiers: callee.modifiers.slice(Number(isNested)) };
}

export function isPlaywrightSuite(node: TSESTree.Node): boolean {
    if (node.type !== AST_NODE_TYPES.MemberExpression) return false;
    const name = ASTUtils.getPropertyName(node);
    return name === 'describe'
        ? node.object.type === AST_NODE_TYPES.Identifier && node.object.name === 'test'
        : PLAYWRIGHT_SUITE_MODES.has(name) && isPlaywrightSuite(node.object);
}

/**
Get the test runner call at a node when each of its modifiers marks the call to run alone or to be skipped.
*/
export function getMarkedTestCall(node: TSESTree.Node, source: TSESLint.SourceCode): TestCall | undefined {
    const call = node.type === AST_NODE_TYPES.CallExpression ? getTestCall(node, source) : undefined;
    return call?.modifiers.every((modifier) => MARKED_TEST_MODIFIERS.has(modifier)) === true ? call : undefined;
}

export function isRunningTestCall(call: TestCall): boolean {
    return call.modifiers.every((modifier) => RUNNING_TEST_MODIFIERS.has(modifier));
}

export function listEnclosingTestCalls(node: TSESTree.Node, source: TSESLint.SourceCode): TestCall[] {
    return source.getAncestors(node).flatMap((ancestor) => getMarkedTestCall(ancestor, source) ?? []);
}

export function getEnclosingTestCall(node: TSESTree.Node, source: TSESLint.SourceCode): TestCall | undefined {
    const parent = findEnclosingFunction(node, source)?.parent;
    return parent?.type === AST_NODE_TYPES.CallExpression ? getTestCall(parent, source) : undefined;
}

export function readTestTable(node: TableCall, context: FileContext): TSESTree.Node | undefined {
    const [table] = node.callee.arguments;
    const callback = findFunction(node.arguments[1], context.sourceCode);
    const isTable = isTableTest(getTestCall(node, context.sourceCode), context);
    return isTable && callback !== undefined && table?.type !== AST_NODE_TYPES.SpreadElement ? table : undefined;
}

export function isTestRelatedPath(path: string): boolean {
    if (path.split(/[\\/]/u).some((folder) => TEST_FOLDERS.has(folder))) return true;
    return TEST_FILE_EXTENSIONS.some((extension) =>
        TEST_FILE_MARKERS.some((marker) => path.endsWith(`.${marker}.${extension}`)),
    );
}

/**
Select the test framework of a file among `frameworks`, in the order of `TEST_FRAMEWORKS`: the first whose modules the
file imports or, without one, the first whose dependencies a package.json file up to the root lists. The imports win,
because a repository can list several frameworks.
*/
export function selectFramework<Framework extends TestFramework>(
    context: FileContext,
    frameworks: readonly Framework[],
): Framework | undefined {
    const ordered = TEST_FRAMEWORKS.flatMap(({ framework }) => frameworks.filter((each) => each === framework));
    return (
        ordered.find((framework) => isFrameworkImported(context, [framework])) ??
        ordered.find((framework) => isFrameworkListed(context, [framework]))
    );
}

/**
Select the test framework of a file among `frameworks`: the first, in the order of `frameworks`, whose modules the file
imports or, without one, the framework that `selectFramework` selects.
*/
export function selectFrameworkInOrder<Framework extends TestFramework>(
    context: FileContext,
    frameworks: readonly Framework[],
): Framework | undefined {
    return (
        frameworks.find((framework) => isFrameworkImported(context, [framework])) ??
        selectFramework(context, frameworks)
    );
}

/**
Check whether a file imports a module of one of `frameworks`.
*/
export function isFrameworkImported(context: FileContext, frameworks: readonly TestFramework[]): boolean {
    const imported = listImportedModules(context.sourceCode);
    return TEST_FRAMEWORKS.some(
        ({ framework, modules }) => frameworks.includes(framework) && modules.some((module) => imported.has(module)),
    );
}

/**
Check whether a module belongs to one of `frameworks`. A global, which has no module, belongs to none.
*/
export function isFrameworkModule(module: string | undefined, frameworks: readonly TestFramework[]): boolean {
    return TEST_FRAMEWORKS.some(({ framework, modules }) => {
        const names: readonly string[] = modules;
        return module !== undefined && frameworks.includes(framework) && names.includes(module);
    });
}

/**
Check whether a node reads the export `name` of a Testing Library package, also through a subpath such as
`@testing-library/react/pure`.
*/
export function isLibraryName(node: TSESTree.Node, name: string, source: TSESLint.SourceCode): boolean {
    const qualified = getModuleName(node, source) ?? '';
    return TESTING_LIBRARY_MODULES.some(
        (module) =>
            qualified === `${module}.${name}` || (qualified.startsWith(`${module}/`) && qualified.endsWith(`.${name}`)),
    );
}

/**
Check whether a node calls a Playwright locator query: `locator`, `frameLocator`, or a `getBy` method of a page, a
frame, or a locator.
*/
export function isLocatorQuery(node: TSESTree.Node): node is MemberCall {
    return (
        node.type === AST_NODE_TYPES.CallExpression &&
        node.callee.type === AST_NODE_TYPES.MemberExpression &&
        PLAYWRIGHT_LOCATOR.test(ASTUtils.getPropertyName(node.callee) ?? '')
    );
}

/**
Check whether a chain of members and calls starts at the global `cy` of Cypress. A local variable named `cy` is not
Cypress.
*/
export function isCypressChain(node: TSESTree.Node, source: TSESLint.SourceCode): boolean {
    let value = node;
    while (value.type === AST_NODE_TYPES.MemberExpression || value.type === AST_NODE_TYPES.CallExpression)
        value = value.type === AST_NODE_TYPES.MemberExpression ? value.object : value.callee;
    return isGlobalName(value, 'cy', source);
}
