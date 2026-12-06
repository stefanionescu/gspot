// ci jobs
export const LINUX_PIPELINE = {
    version: '1.2.3',
    node: 'node@22.0.0',
    packageManager: { name: 'npm' as const, version: '11.10.1' },
    operatingSystems: ['linux' as const],
    projectInstall: [],
    testChecks: [],
};
export const SETUP_CASES = [
    ['github', 0],
    ['github', 29],
    ['gitlab', 0],
    ['gitlab', 29],
] as const;
export const TESTS_PIPELINE = { ...LINUX_PIPELINE, testChecks: ['jest/tests', 'pytest/tests'] };

// git hooks
const BIN_FOLDER_START = { program: 'node', launcher: 'node_modules/.bin/gspot', prefix: [] } as const;
export const HOOK_CASES = [
    ['pre-commit', []],
    ['pre-push', ['origin', 'https://example.com/repository.git']],
    ['commit-msg', ['message']],
] as const;
export const START_COMMANDS = [
    { manager: 'npm', packageManager: 'npm@11.10.1', ...BIN_FOLDER_START },
    {
        manager: 'yarn',
        packageManager: 'yarn@4.13.0',
        program: 'yarn',
        launcher: 'bin/yarn',
        prefix: ['exec', '--', 'gspot'],
    },
    {
        manager: 'mise',
        packageManager: undefined,
        program: 'mise',
        launcher: 'bin/mise',
        prefix: ['exec', '--', 'gspot'],
    },
] as const;

// rule files
export const CI_RULE_CASES = [
    {
        name: 'a GitHub workflow selects CI.md',
        files: { '.github/workflows/test.yml': 'on: push\n' },
        rules: ['CI.md'],
    },
    {
        name: 'a GitLab pipeline selects CI.md',
        files: { '.gitlab-ci.yml': 'test:\n    script: make test\n' },
        rules: ['CI.md'],
    },
    {
        name: 'a repository without a pipeline gets no CI.md',
        files: { 'README.md': '# Notes\n' },
        rules: [],
    },
] as const;
export const PLAYWRIGHT_RULE_CASES = [
    {
        name: 'a scope that depends on playwright without the test runner gets no PLAYWRIGHT.md',
        files: { 'package.json': '{"devDependencies":{"playwright":"1.0.0"}}' },
        rules: [],
    },
    {
        name: 'a scope that depends on @playwright/test gets PLAYWRIGHT.md',
        files: { 'package.json': '{"devDependencies":{"@playwright/test":"1.0.0"}}' },
        rules: ['PLAYWRIGHT.md'],
    },
    {
        name: 'a scope with a Playwright config file gets PLAYWRIGHT.md',
        files: { 'package.json': '{}', 'e2e/playwright.config.ts': 'export default {};\n' },
        rules: ['PLAYWRIGHT.md'],
    },
] as const;
export const POSTGRES_RULE_LIMITS = [
    '20\n  statements, 5 levels of nesting',
    '7 parameters',
    'Inline every function of 2 statements or fewer',
];
export const POSTGRES_RULE_SETTINGS = `[limits]
max_function_statements = 20

[limits.sql]
max_block_nesting = { value = 5, reason = "The report functions branch on several levels." }
`;
export const RUNTIME_RULE_CASES = [
    { name: 'a Deno script', runtime: 'deno', rules: ['DENO.md'] },
    { name: 'a Node.js script', runtime: 'node', rules: [] },
] as const;
export const TAILWIND_PARENT_RULE = {
    files: {
        'package.json': '{"devDependencies":{"tailwindcss":"4.1.0"}}',
        'web/styles.css': '@import "tailwindcss";\n',
    },
    scopes: ['web'],
} as const;
export const TAILWIND_SCOPE_RULE = {
    files: { 'admin/package.json': '{}', 'web/package.json': '{"devDependencies":{"tailwindcss":"4.1.0"}}' },
    scopes: ['web'],
} as const;
export const UNSELECTED_SETTING_RULE = {
    text: `# Guide

Keep {setting:postgres.migrations_folder} in order.
`,
    message: 'In scope ., the rule file GUIDE.md names {setting:postgres.migrations_folder}, which has no value.',
} as const;
