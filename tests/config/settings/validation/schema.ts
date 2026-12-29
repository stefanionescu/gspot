import { SCOPE_PATH_MESSAGES } from '#cli/config/settings/file.ts';

// plugin version validation
export const PLUGIN_VERSION_ERROR =
    'gspot.toml:8: scope.0.tools.stylelint.plugins.0.version: The plugin records name stylelint-acme at two versions. Use one version.';
export const PLUGIN_VERSION_SETTINGS = `configurations = ["css"]

[tools]
stylelint = { plugins = [{ package = "stylelint-acme", rules = {}, version = "1.0.0" }] }

[[scope]]
path = "app"
tools = { stylelint = { plugins = [{ package = "stylelint-acme", rules = {}, version = "2.0.0" }] } }
`;

// published schema
const sqlRun = { name: 'ordinary', setup: ['fixtures/[all].pgsql', 'fixtures/[all].pgsql'] };
export const PUBLISHED_SCHEMA_CASES = [
    {
        name: 'SQL runs declared independently at the root and in a scope',
        input: {
            configurations: ['postgres'],
            postgres: { jobs_last: true, test_runs: [sqlRun, { name: 'cases', setup: [], files: ['tests/**/*.sql'] }] },
            scope: [{ path: 'app', configurations: ['postgres'], postgres: { jobs_last: false, test_runs: [sqlRun] } }],
        },
        valid: true,
    },
    {
        name: 'a text jobs_last value in a scope',
        input: { scope: [{ path: 'app', postgres: { jobs_last: 'no' } }] },
        valid: false,
    },
    { name: 'an empty SQL run list', input: { postgres: { test_runs: [] } }, valid: false },
    { name: 'an empty SQL run name', input: { postgres: { test_runs: [{ ...sqlRun, name: '' }] } }, valid: false },
    {
        name: 'a run without inputs',
        input: { postgres: { test_runs: [{ ...sqlRun, setup: [] }] } },
        valid: false,
    },
    {
        name: 'a case glob that leaves the owner',
        input: { postgres: { test_runs: [{ ...sqlRun, files: ['fixtures/../../*.sql'] }] } },
        valid: false,
    },
    {
        name: 'an absolute exclusion in SQL cases',
        input: { postgres: { test_runs: [{ ...sqlRun, files: ['!/tmp/*'] }] } },
        valid: false,
    },
    {
        name: 'a run without setup',
        input: { postgres: { test_runs: [{ name: 'ordinary', files: ['*.sql'] }] } },
        valid: false,
    },
    {
        name: 'a run with an unknown key',
        input: { postgres: { test_runs: [{ ...sqlRun, commands: [] }] } },
        valid: false,
    },
    {
        name: 'a run with a setup directory above its owner',
        input: { postgres: { test_runs: [{ ...sqlRun, setup: ['../app.sql'] }] } },
        valid: false,
    },
    {
        name: 'a run with an absolute file',
        input: { postgres: { test_runs: [{ ...sqlRun, setup: ['/app.sql'] }] } },
        valid: false,
    },
    {
        name: 'a run with a non-string case',
        input: { postgres: { test_runs: [{ ...sqlRun, files: [true] }] } },
        valid: false,
    },
    {
        name: 'a run with a single setup string',
        input: { postgres: { test_runs: [{ ...sqlRun, setup: 'setup.sql' }] } },
        valid: false,
    },
    { name: 'escaped glob brackets', input: { test_files: [String.raw`src/\[draft\]/*.test.ts`] }, valid: true },
    { name: 'a path with an ASCII control character', input: { test_files: ['src/\u{1}.test.ts'] }, valid: false },
    { name: 'a path with a C1 control character', input: { test_files: ['src/\u{85}.test.ts'] }, valid: false },
    { name: 'a path with an invalid escape', input: { test_files: [String.raw`src/\a.test.ts`] }, valid: false },
    { name: 'a shipped configuration name', input: { configurations: ['python'] }, valid: true },
    { name: 'an unknown configuration name', input: { configurations: ['cobol'] }, valid: false },
    {
        name: 'an unknown configuration name in a scope',
        input: { scope: [{ path: 'api', configurations: ['cobol'] }] },
        valid: false,
    },
    {
        name: 'an empty command',
        input: { command_check: [{ id: 'project/lint', command: [], paths: ['src/**'], stage: 'commit' }] },
        valid: false,
    },
    {
        name: 'an empty program',
        input: { command_check: [{ id: 'project/lint', command: [''], paths: ['src/**'], stage: 'commit' }] },
        valid: false,
    },
    {
        name: 'an empty argument',
        input: { command_check: [{ id: 'project/lint', command: ['lint', ''], paths: ['src/**'], stage: 'commit' }] },
        valid: true,
    },
    {
        name: 'a formatter override without a setting',
        input: { format: { override: [{ paths: ['src/**'] }] } },
        valid: false,
    },
    {
        name: 'an allowed package with a version range',
        input: {
            configurations: ['licenses'],
            licenses: {
                allowed_package: [{ name: 'example', version: '^1.2.3', reason: 'Reviewed its MIT license.' }],
            },
        },
        valid: true,
    },
    {
        name: 'a SQLFluff dialect that injects a directive',
        input: { tools: { sqlfluff: { dialect: 'sqlite\nexclude_rules = ALL' } } },
        valid: false,
    },
    {
        name: 'reasoned registry hosts',
        input: {
            dependencies: {
                allowed_registries: { value: ['registry.example.test'], reason: 'Reviewed the package registry.' },
            },
        },
        valid: true,
    },
    {
        name: 'invalid registry host',
        input: { dependencies: { allowed_registries: { value: [false], reason: 'Reviewed the package registry.' } } },
        valid: false,
    },
] as const;

// rule file validation
export const RULE_FILE_ERRORS = [
    'gspot.toml:4: tools.eslint.plugins.0.path: missing-root.mjs',
    'gspot.toml:5: tools.stylelint.plugins.0.path: missing-root.mjs',
    'gspot.toml:8: security.semgrep_rules.0: missing-root.yml',
    'gspot.toml:12: scope.0.tools.eslint.plugins.0.path: missing-scope.mjs',
    'gspot.toml:13: scope.0.security.semgrep_rules.0: missing-scope.yml',
] as const;
export const RULE_FILE_SETTINGS = {
    configurations: ['javascript', 'security', 'css'],
    tools: {
        eslint: { plugins: [{ name: 'root', path: 'missing-root.mjs', rules: {} }] },
        stylelint: { plugins: [{ path: 'missing-root.mjs', rules: {} }] },
    },
    security: { semgrep_rules: ['missing-root.yml', 'present.yml'] },
    scope: [
        {
            path: 'app',
            tools: { eslint: { plugins: [{ name: 'local', path: 'missing-scope.mjs', rules: {} }] } },
            security: { semgrep_rules: ['missing-scope.yml', 'present.yml'] },
        },
    ],
} as const;

// schema validation
export const BOUNDARY_IMPORT_RULES = `[[import_rule]]
name = "storage"
paths = ["storage/**"]

[[import_rule]]
name = "app"
paths = ["app/**"]
can_import = ["storage"]
`;
export const INVALID_LICENSES = ['MTI', 'MIT OR Apache-2.0'];
export const ORDERED_IMPORT_RULES = `[[import_rule]]
name = "storage"
paths = ["storage/**"]

[[import_rule]]
name = "app"
paths = ["app/**"]

[[import_rule]]
name = "entry"
paths = ["entry/**"]
`;
export const REFUSED_RULE_OPTIONS = [
    {
        tool: 'commitlint',
        configuration: 'commits',
        toml: '[tools.commitlint.rules]\nheader-max-length = 0\n',
        start: 'gspot.toml:3: tools.commitlint.rules.header-max-length:',
        command: 'gspot ignore commits/commitlint --rule header-max-length',
    },
    {
        tool: 'eslint',
        configuration: 'javascript',
        toml: '[tools.eslint.rules]\neqeqeq = "error"\n',
        start: 'gspot.toml:3: tools.eslint.rules.eqeqeq:',
        command: 'gspot ignore javascript/eslint --rule eqeqeq',
    },
    {
        tool: 'markdownlint',
        configuration: 'markdown',
        toml: '[tools.markdownlint.rules]\nMD041 = true\n',
        start: 'gspot.toml:3: tools.markdownlint.rules.MD041:',
        command: 'gspot ignore markdown/markdownlint --rule MD041',
    },
    {
        tool: 'stylelint',
        configuration: 'css',
        toml: '[tools.stylelint.rules]\ncolor-hex-length = ["short", { severity = "warning" }]\n',
        start: 'gspot.toml:3: tools.stylelint.rules.color-hex-length:',
        command: 'gspot ignore css/stylelint --rule color-hex-length',
    },
    {
        tool: 'stylelint',
        configuration: 'css',
        toml: '[tools.stylelint.rules]\ncolor-named = false\n',
        start: 'gspot.toml:3: tools.stylelint.rules.color-named:',
        command: 'gspot ignore css/stylelint --rule color-named',
    },
] as const;
const RELATIVE_PATH_GUIDANCE = 'Use a relative path with forward slashes, without parent traversal or a drive prefix.';
export const REFUSED_SCOPE_PATHS = [
    ['../outside', RELATIVE_PATH_GUIDANCE],
    ['/outside', RELATIVE_PATH_GUIDANCE],
    ['C:/absolute', RELATIVE_PATH_GUIDANCE],
    [String.raw`\\host\share`, RELATIVE_PATH_GUIDANCE],
    ['bad\0path', RELATIVE_PATH_GUIDANCE],
    ['.gspot/tools', SCOPE_PATH_MESSAGES.gspot],
    ['.GSPOT', SCOPE_PATH_MESSAGES.gspot],
    ['nul.txt', SCOPE_PATH_MESSAGES.portable],
    ['a ', SCOPE_PATH_MESSAGES.portable],
    ['apps//web', SCOPE_PATH_MESSAGES.portable],
    ['apps/a<b', SCOPE_PATH_MESSAGES.portable],
] as const;
export const VALID_LICENSES = ['MIT', 'GPL-2.0-only WITH Classpath-exception-2.0'];
