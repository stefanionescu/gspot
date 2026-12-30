// authored files
export const AUTHORED_TEXT = 'authored\n';

// node modules
export const IGNORE_ALL_PATTERN = '*\n';

// project sandboxes
export const NPM_INSTALL_FLAGS = ['--ignore-scripts', '--no-audit', '--no-fund'] as const;
export const PNPM_WORKSPACE = 'packages:\n  - "**"\n';
export const PYTHON_INDEX_NAME = 'gspot-test';
export const PYTHON_PROJECT_FILES = {
    'pyproject.toml': `[project]
name = "authored"
version = "1.0.0"
dependencies = ["authored-dependency"]
`,
    '.venv/authored.txt': 'keep the project environment',
    'source.py': 'import os\n',
} as const;
export const PYTHON_PROJECT_IGNORES = [
    'json/v8r',
    'security/semgrep',
    'format/editorconfig-checker',
    'python/basedpyright',
    'python/pydoclint',
    'python/deptry',
    'python/vulture',
] as const;
export const SANDBOX_PACKAGES = {
    '@nestjs/common': '11.2.3',
    '@types/react': '19.1.13',
    '@vitest/coverage-v8': '4.1.12',
    astro: '7.3.8',
    'drizzle-kit': '0.31.11',
    'drizzle-orm': '0.45.4',
    expo: '58.1.1',
    jest: '30.2.0',
    next: '16.4.1',
    pnpm: '10.34.6',
    react: '19.1.1',
    'react-dom': '19.1.1',
    svelte: '5.57.0',
    vitest: '4.1.12',
    vue: '3.5.42',
    wrangler: '4.151.1',
} as const;
export const UV_PROJECT_VARIABLES = ['UV_PROJECT', 'UV_WORKING_DIR', 'UV_PROJECT_ENVIRONMENT'] as const;

// repository sandboxes
export const CHANGED_CONTEXT = 'changed context';
export const LFS_ATTRIBUTES = '*.bin filter=lfs diff=lfs merge=lfs -text\n';
export const MEMBERS_MIGRATION_PATH = 'migrations/20240301_members.sql';
export const MERGE_CONFLICT = `${'<'.repeat(7)} HEAD
ours
${'='.repeat(7)}
theirs
${'>'.repeat(7)} branch
`;
export const NESTED_SCOPE_FILES = {
    'outside.txt': 'repository context',
    'nested settings/source.txt': 'committed',
} as const;
export const PUSH_CONTENT = {
    base: 'echo base\n',
    reviewed: 'echo reviewed\n',
    broken: 'if then\n',
    working: 'echo repaired only in the working tree\n',
    settings: 'invalid working policy',
} as const;
export const PUSH_WORKING_TREE = { settings: PUSH_CONTENT.settings, changed: PUSH_CONTENT.working } as const;
export const TEAMS_MIGRATION_PATH = 'migrations/20240201_teams.sql';
export const TEAMS_TABLE_SQL = 'CREATE TABLE teams (id integer PRIMARY KEY);\n';

// rule tester
export const RULE_TESTER_PARSER_OPTIONS = {
    ecmaVersion: 'latest',
    sourceType: 'module',
    ecmaFeatures: { jsx: true },
} as const;
export const RULE_TESTER_ROOT = '/repo';
export const TYPED_RULE_FILES = ['file.ts', 'react.tsx'] as const;
export const TYPED_RULE_FOLDER_PREFIX = 'typed-rules-';
export const TYPED_RULE_TSCONFIG = JSON.stringify({
    compilerOptions: { strict: true, target: 'esnext', module: 'nodenext', lib: ['esnext', 'dom'], jsx: 'preserve' },
    include: ['*.ts', '*.tsx'],
});

// sandbox creation
export const SANDBOX_GITIGNORE = 'node_modules\n';
export const SANDBOX_PACKAGE_JSON = {
    name: 'example',
    version: '1.0.0',
    private: true,
    description: 'A sandbox.',
    type: 'module',
    packageManager: 'npm@11.10.1',
} as const;
export const SANDBOX_REMOVAL_REASON = 'The sandbox exercises selected checks without this configuration.';

// settings text
export const APP_SCOPE_SETTINGS = `[[scope]]
path = "app"
configurations = ["typescript"]
`;
export const BUN_SCANNER_SETTINGS = 'dependencies.bun_scanner = "@socketsecurity/bun-security-scanner"\n';
export const HOOKS_SETTINGS = '[hooks]\nenabled = true\n';
export const MALFORMED_SETTINGS = 'malformed = [';
export const SETTING_REASON = 'The project contract requires this reviewed exception.';

// SQL dependency checks
const MOVED_PROVIDER = 'supabase/migrations/3_provider.sql';
export const SQL_CASE = 'tests/helper.pgsql';
export const SQL_CONSUMER = 'supabase/migrations/2_consumer.sql';
const SQL_HOOK = `[auth.hook.custom_access_token]
enabled=true
uri="pg-functions://postgres/accounts/token"
`;
export const SUPABASE_CONFIG_PATH = 'supabase/config.toml';
export const SQL_FAILURES = [
    {
        check: 'postgres/migration-dependencies',
        file: SQL_CONSUMER,
        text: 'SELECT missing_migration();',
        rule: 'missing-object',
        line: 1,
        column: 8,
    },
    {
        check: 'postgres/test-dependencies',
        file: SQL_CASE,
        text: 'SELECT missing_case();',
        rule: 'missing-object',
        line: 1,
        column: 8,
    },
    {
        check: 'supabase/hook-dependencies',
        file: SUPABASE_CONFIG_PATH,
        text: SQL_HOOK.replace('/token', '/missing'),
        rule: 'hook-target',
        line: 3,
        column: 1,
    },
] as const;
const SQL_FUNCTIONS = `CREATE SCHEMA accounts;
CREATE FUNCTION accounts.token(data jsonb) RETURNS jsonb LANGUAGE sql RETURN data;
GRANT USAGE ON SCHEMA accounts TO supabase_auth_admin;
CREATE FUNCTION ready() RETURNS int LANGUAGE sql RETURN 1;`;
export const SQL_PROVIDER = 'supabase/migrations/1_provider.sql';
const SQL_SETUP = 'setup.pgsql';
export const SQL_FILES = {
    [SUPABASE_CONFIG_PATH]: SQL_HOOK,
    [SQL_PROVIDER]: SQL_FUNCTIONS,
    [SQL_CONSUMER]: 'SELECT ready();',
    [SQL_SETUP]: '\\ir tests/helper.pgsql\n',
    [SQL_CASE]: 'SELECT ready();',
};
export const SQL_SETTINGS = `[postgres]
test_runs=[{name="ordinary",setup=["setup.pgsql"]}]
[[scope]]
path="tests"
configurations=["sql"]
`;

// staged SQL dependencies
export const SQL_CASE_DELETION = {
    change: 'deleting a child include',
    check: 'postgres/test-dependencies',
    commandArguments: ['rm', '--cached', SQL_CASE],
    path: SQL_CASE,
    finding: { file: SQL_SETUP, rule: 'invalid-include', line: 1, column: 1 },
    site: SQL_CASE,
} as const;
export const SQL_PROVIDER_MOVE = {
    change: 'moving a provider to a later migration',
    check: 'postgres/migration-dependencies',
    commandArguments: ['mv', SQL_PROVIDER, MOVED_PROVIDER],
    path: SQL_PROVIDER,
    finding: { file: SQL_CONSUMER, rule: 'late-object', line: 1, column: 8 },
    site: `${MOVED_PROVIDER}:4:1`,
} as const;

// tool install
export const EMPTY_TOOL_INSTALL = { installed: [], missing: [], notes: [], steps: [] };
