// mocha constructs
export const MOCHA_CONSTRUCTS = new Set([
    'describe',
    'context',
    'it',
    'specify',
    'before',
    'after',
    'beforeAll',
    'afterAll',
    'beforeEach',
    'afterEach',
]);

// no-async-suite-callbacks rule
export const ASYNC_SUITE_FRAMEWORKS = ['cypress', 'jest', 'mocha'] as const;
export const ASYNC_SUITE_MODIFIERS = new Set(['only', 'each']);

// no-exclusive-tests rule
export const EXCLUSIVE_TEST_NAMES = new Set(['context', 'describe', 'it', 'specify', 'test']);

// no-forced-ui-actions rule
export const CYPRESS_ACTIONS: ReadonlyMap<string | null, number> = new Map([
    ['click', 0],
    ['check', 0],
    ['clear', 0],
    ['dblclick', 0],
    ['rightclick', 0],
    ['select', 1],
    ['trigger', 1],
    ['type', 1],
    ['uncheck', 0],
]);
export const PLAYWRIGHT_ACTIONS: ReadonlyMap<string | null, number> = new Map([
    ['check', 0],
    ['clear', 0],
    ['click', 0],
    ['dblclick', 0],
    ['dragTo', 1],
    ['fill', 1],
    ['hover', 0],
    ['selectOption', 1],
    ['selectText', 0],
    ['setChecked', 1],
    ['tap', 0],
    ['uncheck', 0],
]);

// no-nested-vitest-mock rule
export const VITEST_MOCK_RECEIVERS = new Set(['vi', 'vitest']);

// no-overflowing-test-timeout rule
export const MAXIMUM_TIMER_DELAY = 2_147_483_647;

// no-ui-test-debugging rule
export const DEBUG_METHODS: ReadonlyMap<string | null, readonly string[]> = new Map([
    ['pause', ['cypress', 'page']],
    ['debug', ['cypress', 'library']],
    ['logTestingPlaygroundURL', ['library']],
]);
export const DEBUG_ROOTS = new Set(['cy', 'page', 'screen']);
export const TESTING_LIBRARY_DEBUGGERS = [
    'screen.debug',
    'screen.logTestingPlaygroundURL',
    'render.debug',
    'prettyDOM',
    'logRoles',
];

// playwright locators
export const PLAYWRIGHT_LOCATOR = /^(?:(?:locator|frameLocator)$|getBy)/u;

// test frameworks
export const CALL_STEP = '()';
const JASMINE_PACKAGES = ['jasmine', 'jasmine-core', 'jasmine-node', 'karma-jasmine'] as const;
export const MARKED_TEST_MODIFIERS = new Set(['only', 'skip']);
export const PLAYWRIGHT_SUITE_MODES: ReadonlySet<string | null> = new Set(['parallel', 'serial']);
export const RUNNING_TEST_MODIFIERS = new Set([
    'only',
    'concurrent',
    'failing',
    'sequential',
    'fails',
    'fail',
    'parallel',
    'serial',
]);
export const TABLE_FRAMEWORKS = ['bun', 'jest', 'vitest'] as const;
export const TABLE_TEST_NAMES = new Set(['test', 'it', 'describe', 'suite']);
export const TEST_CALL_FRAMEWORKS = ['bun', 'jest', 'mocha', 'nodeTest', 'playwright', 'vitest'] as const;
export const TEST_FILE_EXTENSIONS = ['js', 'mjs', 'cjs', 'jsx', 'vue', 'ts', 'mts', 'cts', 'tsx'];
export const TEST_FILE_MARKERS = ['test', 'spec', 'cy', 'e2e', 'mock'];
export const TEST_FOLDERS = new Set(['__tests__', '__mocks__']);
/**
The order decides which framework a file uses: the first whose modules it imports or, without one, the first whose
dependencies a package.json file lists. A file that imports no framework runs its tests as globals, so the frameworks
whose tests run as globals, as `globals` says, come first.
*/
export const TEST_FRAMEWORKS = [
    { framework: 'jest', modules: ['jest', '@jest/globals'], dependencies: ['jest', '@jest/globals'], globals: true },
    { framework: 'jasmine', modules: JASMINE_PACKAGES, dependencies: JASMINE_PACKAGES, globals: true },
    { framework: 'vitest', modules: ['vitest', 'vitest/node'], dependencies: ['vitest'], globals: true },
    { framework: 'mocha', modules: ['mocha'], dependencies: ['mocha'], globals: true },
    { framework: 'cypress', modules: ['cypress'], dependencies: ['cypress'], globals: true },
    { framework: 'ava', modules: ['ava'], dependencies: ['ava'], globals: false },
    { framework: 'qunit', modules: ['qunit'], dependencies: ['qunit'], globals: false },
    { framework: 'playwright', modules: ['@playwright/test'], dependencies: ['@playwright/test'], globals: false },
    { framework: 'nodeTest', modules: ['node:test'], dependencies: [], globals: false },
    { framework: 'bun', modules: ['bun:test'], dependencies: [], globals: false },
    { framework: 'uvu', modules: ['uvu', 'uvu/assert'], dependencies: ['uvu'], globals: false },
    { framework: 'chai', modules: ['chai'], dependencies: ['chai'], globals: false },
    // A register module adds the `expect`, `assert`, or `should` of chai as a global, which require-test-assertions
    // does not count as an assertion, so the module is no evidence that a file asserts.
    {
        framework: 'chaiRegister',
        modules: ['chai/register-assert', 'chai/register-expect', 'chai/register-should'],
        dependencies: [],
        globals: false,
    },
    { framework: 'sinon', modules: ['sinon'], dependencies: ['sinon'], globals: false },
    { framework: 'supertest', modules: ['supertest'], dependencies: ['supertest'], globals: false },
    {
        framework: 'nodeAssert',
        modules: ['assert', 'assert/strict', 'node:assert', 'node:assert/strict'],
        dependencies: [],
        globals: false,
    },
    { framework: 'cdkAssertions', modules: ['aws-cdk-lib/assertions'], dependencies: [], globals: false },
    { framework: 'angularHttpTesting', modules: ['@angular/common/http/testing'], dependencies: [], globals: false },
] as const;
export const TEST_KINDS = new Map<string, 'test' | 'suite' | 'hook'>([
    ['it', 'test'],
    ['specify', 'test'],
    ['test', 'test'],
    ['describe', 'suite'],
    ['context', 'suite'],
    ['suite', 'suite'],
    ['fdescribe', 'suite'],
    ['before', 'hook'],
    ['after', 'hook'],
    ['beforeAll', 'hook'],
    ['afterAll', 'hook'],
    ['beforeEach', 'hook'],
    ['afterEach', 'hook'],
]);

// no-early-test-return rule
// A file that imports more than one of these frameworks uses the first in this order, also when it imports a framework
// that turns the rule off.
export const EARLY_RETURN_FRAMEWORKS = ['playwright', 'nodeTest', 'bun', 'vitest', 'mocha'] as const;
export const EARLY_RETURN_GUARD = [
    ':function > BlockStatement[body.length>1] > IfStatement:first-child[alternate=null]',
    ':matches([consequent.type="ReturnStatement"][consequent.argument=null], [consequent.body.length=1][consequent.body.0.type="ReturnStatement"][consequent.body.0.argument=null])',
].join('');
const PLAYWRIGHT_TEST_MODIFIERS = new Set(['only', 'fail']);
export const EARLY_RETURN_MODIFIERS = {
    mocha: RUNNING_TEST_MODIFIERS,
    vitest: RUNNING_TEST_MODIFIERS,
    playwright: PLAYWRIGHT_TEST_MODIFIERS,
    nodeTest: new Set(['only']),
    bun: new Set(['only']),
};
export const EARLY_RETURN_OFF_FRAMEWORKS = ['ava', 'jasmine', 'jest', 'qunit'] as const;

// no-empty-test-file rule
export const TEST_DECLARATIONS = new Set([
    ...['it', 'test'].flatMap((name) =>
        [
            '',
            '.concurrent',
            '.concurrent.only',
            '.concurrent.skip',
            '.concurrent.each',
            '.concurrent.only.each',
            '.concurrent.skip.each',
            '.each',
            '.failing',
            '.failing.each',
            '.only.failing',
            '.skip.failing',
            '.only',
            '.only.each',
            '.skip.each',
            '.todo',
            '.runIf',
            '.skipIf',
            '.fails',
            '.fails.each',
            '.sequential',
            '.sequential.each',
            '.for',
            '.prop',
        ].map((suffix) => name + suffix),
    ),
    'it.skip',
    'fit',
    'xit',
    'specify',
    'specify.skip',
    'specify.only',
    'xspecify',
    'ruleTester.run',
    'Deno.test',
    'Deno.test.only',
    'Deno.test.ignore',
]);
export const TEST_FILE_PATTERN = new RegExp(
    String.raw`\.(?:test|spec|cy)\.(?:${TEST_FILE_EXTENSIONS.join('|')})$`,
    'u',
);
export const TITLED_TEST_DECLARATIONS = new Set(['test.skip', 'test.fail', 'test.fail.only', 'test.fixme']);

// no-unexplained-test-skips rule
export const EXPLANATION_LETTER = /\p{L}/u;
const MOCHA_SKIPPED_CALLS = {
    skipped: ['it', 'describe', 'context', 'specify'],
    disabled: ['xit', 'xdescribe', 'xcontext', 'xspecify'],
} as const;
export const SKIPPED_TEST_CALLS = {
    cypress: MOCHA_SKIPPED_CALLS,
    jasmine: { skipped: [], disabled: ['xit', 'xdescribe', 'xcontext'] },
    jest: { skipped: ['test', 'it', 'describe'], disabled: ['xtest', 'xit', 'xdescribe'] },
    vitest: { skipped: ['it', 'test', 'describe', 'suite'], disabled: [] },
    mocha: MOCHA_SKIPPED_CALLS,
    playwright: { skipped: [], disabled: [] },
} as const;
// A file that imports more than one of these frameworks uses the first in this order.
export const SKIP_FRAMEWORKS = ['playwright', 'nodeTest', 'vitest', 'jest', 'mocha', 'jasmine', 'cypress'] as const;

// prefer-test-table rule
export const CONCRETE_TEST_MODIFIERS = new Set([
    'only',
    'concurrent',
    'failing',
    'fail',
    'slow',
    'fails',
    'sequential',
]);
export const SIMILAR_TEST_FRAMEWORKS = ['bun', 'jest', 'playwright', 'vitest'] as const;
export const SIMILAR_TEST_LIMITS = { tests: 3, statements: 2, parameters: 3 };
export const SIMILAR_TEST_NAMES = new Set(['it', 'test']);

// test table calls
export const TABLE_CALL =
    'CallExpression[callee.type="CallExpression"][callee.callee.type="MemberExpression"][callee.callee.property.name="each"][arguments.length>1]';

// test-hooks-first rule
export const TEST_AFTER_HOOK_NAMES = new Set(['after', 'afterAll', 'afterEach']);

// testing library
export const TESTING_LIBRARY_MODULES = [
    '@testing-library/dom',
    '@testing-library/react',
    '@testing-library/vue',
    '@testing-library/angular',
    '@testing-library/svelte',
    '@testing-library/preact',
];

// testing-library-queries rule
export const ALL_QUERY_METHOD = /^(?:get|query)AllBy[A-Z]/u;
export const PRESENCE_MATCHERS: ReadonlySet<string | null> = new Set([
    'toBeInTheDocument',
    'toBeTruthy',
    'toBeDefined',
]);
export const QUERY_ASSERTION =
    'CallExpression[arguments.length=0][callee.type="MemberExpression"][callee.property.name=/^(?:toBeInTheDocument|toBeTruthy|toBeDefined|toBeNull|toBeFalsy)$/]';
export const QUERY_METHOD = /^(?:get|query|find)(?:All)?By[A-Z]/u;
export const REMOVAL_CALLBACK = [
    'CallExpression > CallExpression.arguments:first-child',
    'CallExpression > ArrowFunctionExpression.arguments:first-child[async=false] > CallExpression.body',
    'CallExpression > :matches(ArrowFunctionExpression, FunctionExpression).arguments:first-child[async=false][generator=false] > BlockStatement.body[body.length=1] > ReturnStatement > CallExpression.argument',
].join(', ');
