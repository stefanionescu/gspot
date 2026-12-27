import { MARKED_TEST_MODIFIERS, RUNNING_TEST_MODIFIERS } from '../testing.ts';

// assertion evidence
// `chaiRegister` is not listed, because its modules add the `expect`, `assert`, or `should` of chai as a global,
// which require-test-assertions does not count as an assertion.
export const EVIDENCE_FRAMEWORKS = [
    'angularHttpTesting',
    'bun',
    'cdkAssertions',
    'chai',
    'cypress',
    'jasmine',
    'jest',
    'nodeAssert',
    'playwright',
    'sinon',
    'supertest',
    'uvu',
    'vitest',
] as const;

// assertion kinds
export const EXPECT_SETUP =
    /^(?:vitest|bun:test)\.expect\.(?:extend|addEqualityTesters|addSnapshotSerializer|getState|setState|assertions|hasAssertions)$/u;
export const GLOBAL_EXPECTS = new Set([
    'expect',
    'expectAsync',
    'expectObservable',
    'expectSubscriptions',
    'expectTypeOf',
]);
export const GLOBAL_EXPECT_FRAMEWORKS = ['bun', 'cypress', 'jasmine', 'jest', 'playwright'] as const;
export const NODE_TEST_NAME = /^(?:node:)?test(?:\.|$)/u;
export const PLAYWRIGHT_EXPECT = /^@playwright\/test\.(?:test\.)?expect(?:\.|$)/u;
export const RUNNER_ASSERTION = /^(?:vitest|bun:test)\.expect(?:\.|$)/u;
export const SCRIPT_ASSERTIONS = [
    /^chai\.(?:assert(?:\.|$)|expect$)/u,
    /^sinon\.assert\.[^.]+$/u,
    /^supertest\.[^.]+\.expect(?:\.|$)/u,
    /^uvu\/assert\./u,
    /^aws-cdk-lib\/assertions\.Template\.from(?:Stack|JSON|String)\.(?:resourceCountIs|resourcePropertiesCountIs|hasResourceProperties|hasResource|allResources|allResourcesProperties|hasParameter|hasOutput|hasMapping|hasCondition|templateMatches)$/u,
    /^aws-cdk-lib\/assertions\.Annotations\.fromStack\.has(?:No)?(?:Error|Warning|Info)$/u,
    /^aws-cdk-lib\/assertions\.Tags\.fromStack\.has(?:Values|None)$/u,
];
export const TYPE_ASSERTION = /^(?:vitest\.(?:expectTypeOf|assertType)|expect-type\.expectTypeOf)(?:\.|$)/u;

// no-cypress-then-assertions rule
export const ASSERTION_DEPTHS = new Map([
    ['expect', 3],
    ['assert', 2],
]);
export const CYPRESS_QUERIES: ReadonlySet<string | null> = new Set([
    'children',
    'closest',
    'contains',
    'eq',
    'filter',
    'find',
    'first',
    'focused',
    'get',
    'last',
    'next',
    'nextAll',
    'nextUntil',
    'not',
    'parent',
    'parents',
    'parentsUntil',
    'prev',
    'prevAll',
    'prevUntil',
    'root',
    'shadow',
    'siblings',
]);
export const LITERAL_KINDS = new Map([
    ['string', 'string'],
    ['number', 'value'],
    ['bigint', 'value'],
    ['boolean', 'value'],
    ['object', 'value'],
]);
export const SAFE_OPERANDS = new Map([
    ['TemplateLiteral', ['string', 'expressions']],
    ['UnaryExpression', ['value', 'argument']],
    ['BinaryExpression', ['value', 'left', 'right']],
    ['LogicalExpression', ['value', 'left', 'right']],
    ['ConditionalExpression', ['value', 'test', 'consequent', 'alternate']],
    ['ArrayExpression', ['record', 'elements']],
    ['ObjectExpression', ['record', 'properties']],
    ['Property', ['value', 'value']],
]);
export const SELECTOR_TEXT = /^(?:'(?!@)|"(?!@)|`[^@`$])/u;
export const STRING_CALLS = new Set(['yielded.text', 'string.trim', 'string.toLowerCase', 'string.toUpperCase']);
export const THEN_CALLBACK =
    'CallExpression[callee.type="MemberExpression"][callee.property.name="then"][optional=false][callee.optional=false][arguments.length=1] > :matches(ArrowFunctionExpression, FunctionExpression)[async=false][generator=false][params.length=1] > BlockStatement.body';

// no-misplaced-assertions rule
export const STATEMENT_LINKS = new Set<string>([
    'ChainExpression',
    'AwaitExpression',
    'YieldExpression',
    'TSNonNullExpression',
]);

// require-test-assertions rule
export const ASSERTION_CALLBACKS: ReadonlySet<string | null> = new Set([
    'catch',
    'every',
    'filter',
    'finally',
    'find',
    'forEach',
    'map',
    'reduce',
    'some',
    'step',
    'subscribe',
    'then',
    'waitFor',
]);
export const ASSERTION_CALLEE = /^(?:(?:chai\.)?(?:expect|assert|should)(?:\.\w+)*|\w+\.should(?:\.\w+)*)$/u;
export const CHAI_TERMINALS: ReadonlySet<string | null> = new Set([
    'Arguments',
    'NaN',
    'arguments',
    'empty',
    'exist',
    'extensible',
    'false',
    'finite',
    'frozen',
    'null',
    'ok',
    'sealed',
    'true',
    'undefined',
]);
export const CHECKED_TEST_FRAMEWORKS = [
    'bun',
    'chai',
    'cypress',
    'jasmine',
    'jest',
    'mocha',
    'nodeTest',
    'playwright',
    'sinon',
    'supertest',
    'uvu',
    'vitest',
] as const;
export const CHECKED_TEST_MODIFIERS: ReadonlySet<string> = new Set([
    ...MARKED_TEST_MODIFIERS,
    ...RUNNING_TEST_MODIFIERS,
    'each',
]);
export const CHECKED_TEST_NAMES: ReadonlySet<string> = new Set(['it', 'specify', 'test']);
export const DONE_CALLBACKS =
    'CallExpression[arguments.length>0] > Identifier.callee, CallExpression[callee.property.name="catch"] > Identifier.arguments:first-child, CallExpression[callee.property.name=/^(?:then|subscribe)$/] > Identifier.arguments:nth-child(2), CallExpression[callee.property.name="subscribe"] > ObjectExpression > Property[key.name="error"] > Identifier.value';
export const HTTP_EXPECTATIONS: ReadonlySet<string | null> = new Set(['expectOne', 'expectNone', 'verify']);
export const HTTP_TESTING_MODULE = '@angular/common/http/testing';
