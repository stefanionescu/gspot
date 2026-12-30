import { MISSING_SQL_SCOPE_MESSAGE } from '#tests/config/setup/configurations.ts';

// ignored checks
export const UNSELECTED_IGNORE_CASES = [
    {
        name: 'an ignore of a check that no scope selects gets no unmatched-path for its paths',
        files: { 'source.sh': 'echo example\n' },
        tables: `[[ignore]]
check = "sql/sqlfluff"
paths = ["db/**"]
reason = "The dumps keep their spacing."
`,
        findings: [
            {
                rule: 'unselected-check',
                message:
                    'sql/sqlfluff under [[ignore]] belongs to sql, which no scope selects. Run gspot unignore sql/sqlfluff, or gspot add sql.',
            },
        ],
    },
    {
        name: 'an ignore without paths of a check that only a [[scope]] with no folder selects gets unselected-check',
        files: { 'source.sh': 'echo example\n' },
        tables: `[[ignore]]
check = "sql/sqlfluff"
reason = "The dumps keep their spacing."

[[scope]]
path = "db"
configurations = ["sql"]
`,
        findings: [
            { rule: 'unmatched-path', message: 'db under scope.0.path matches no tracked file or folder.' },
            {
                rule: 'unselected-check',
                message: MISSING_SQL_SCOPE_MESSAGE,
            },
        ],
    },
] as const;
export const UNSELECTED_IGNORE_SAMPLE = {
    files: { 'src/kept.txt': 'kept\n', 'scripts/build.sh': 'echo build\n' },
    tables: `[[command_check]]
id = "reports/count"
command = ["true"]
paths = ["src/**"]
stage = "manual"

[[ignore]]
check = "reports/count"
paths = ["src/**"]
reason = "The counter reads only its own output."

[[ignore]]
check = "gspot/suppressions"
paths = ["src/**"]
reason = "The vendored sources keep their own comments."

[[ignore]]
check = "bash/shellcheck"
paths = ["scripts/**"]
reason = "The vendored scripts keep their upstream style."

[[ignore]]
check = "python/ruff"
reason = "The Python tools moved to another repository."

[[scope]]
path = "scripts"
configurations = ["bash"]
`,
    message:
        'python/ruff under [[ignore]] belongs to python, which no scope selects. Run gspot unignore python/ruff, or gspot add python.',
} as const;

// import rules
export const CHILD_SCOPE_RULE_SAMPLE = {
    files: { 'apps/web/main.ts': 'export const web = 1;\n', 'apps/api/main.ts': 'export const api = 1;\n' },
    scopes: [{ path: 'apps/web' }, { path: 'apps/api' }],
    tables: `[[import_rule]]
name = "apps"
paths = ["apps/**"]

[[import_rule]]
name = "web"
paths = ["apps/web/**"]
`,
    findings: [{ check: 'gspot/unmatched-paths', rule: 'empty-import-rule' }],
} as const;
export const EMPTY_IMPORT_RULE_CASES = [
    {
        name: 'a rule below a wider rule that keeps other files is told to move above it',
        files: {
            'tests/stack.ts': 'export const stack = 1;\n',
            'tests/functions/check.ts': 'export const check = 1;\n',
        },
        tables: `[[import_rule]]
name = "stack test harness"
paths = ["tests/**"]

[[import_rule]]
name = "function test harness"
paths = ["tests/functions/**"]
`,
        findings: [
            {
                rule: 'empty-import-rule',
                message:
                    'The import rule "function test harness" owns no file: "stack test harness" above it owns every file that its paths match. Move it above "stack test harness", or delete it.',
            },
        ],
    },
    {
        name: 'a rule below rules that it leaves with no file when moved is told to go',
        files: { 'src/a/one.ts': 'export const one = 1;\n', 'src/b/two.ts': 'export const two = 2;\n' },
        tables: `[[import_rule]]
name = "a"
paths = ["src/a/**"]

[[import_rule]]
name = "b"
paths = ["src/b/**"]

[[import_rule]]
name = "source"
paths = ["src/**"]
`,
        findings: [
            {
                rule: 'empty-import-rule',
                message:
                    'The import rule "source" owns no file: "a" and "b" above it own every file that its paths match. Delete it.',
            },
        ],
    },
    {
        name: 'a rule over test files owns them and reports nothing',
        files: { 'src/app.ts': 'export const app = 1;\n', 'tests/app.test.ts': 'export const tested = 1;\n' },
        tables: `[[import_rule]]
name = "app"
paths = ["src/**"]

[[import_rule]]
name = "tests"
paths = ["tests/**"]
`,
        findings: [],
    },
    {
        name: 'a rule whose paths match no file reports only unmatched-path',
        files: { 'src/app.ts': 'export const app = 1;\n' },
        tables: `[[import_rule]]
name = "app"
paths = ["src/**"]

[[import_rule]]
name = "gone"
paths = ["gone/**"]
`,
        findings: [{ rule: 'unmatched-path', message: 'gone/** under [[import_rule]] matches no tracked file.' }],
    },
    {
        name: 'a rule of a dot folder below a rule of its parent owns the dot files and reports nothing',
        files: { 'app/source.ts': 'export const app = 1;\n', 'app/.hidden/source.ts': 'export const hidden = 1;\n' },
        tables: `[[import_rule]]
name = "app"
paths = ["app/**"]

[[import_rule]]
name = "hidden"
paths = ["app/.hidden/**"]
`,
        findings: [],
    },
    {
        name: 'a rule of a parent below the rule of its dot folder, with no other file, reports only unmatched-path',
        files: { 'src/.x/a.ts': 'export const a = 1;\n' },
        tables: `[[import_rule]]
name = "hidden"
paths = ["src/.x/**"]

[[import_rule]]
name = "source"
paths = ["src/**"]
`,
        findings: [{ rule: 'unmatched-path', message: 'src/** under [[import_rule]] matches no tracked file.' }],
    },
] as const;
export const FOLDERS_ONLY_RULE_SAMPLE = {
    files: { 'src/lib/value.ts': 'export const value = 1;\n' },
    tables: `[[import_rule]]
name = "library"
paths = ["src/*"]
`,
    message: 'src/* under [[import_rule]] matches no tracked file.',
} as const;

// scope paths
export const EXTGLOB_SCOPE_TABLES = `[[scope.format.override]]
paths = ["!(generated)/**"]
quotes = "single"
`;
export const UNMATCHED_PATH_CASES = [
    {
        name: 'primitive lists and nested record paths',
        files: { 'scripts/kept.sh': 'echo kept\n', 'src/kept.txt': 'kept\n' },
        settings: {
            configurations: ['bash'],
            import_rule: [{ name: 'core', paths: ['src/**', 'gone/**'] }],
            structure: {
                environment_readers: ['scripts/kept.sh', 'scripts/gone.sh'],
            },
        },
        unmatched: [
            ['gone/**', '[[import_rule]]'],
            ['scripts/gone.sh', 'structure.environment_readers'],
        ],
    },
    {
        name: 'inherited paths are audited once from the repository root',
        files: { 'app/kept.sh': 'echo kept\n', 'app/deep/kept.sh': 'echo kept\n' },
        settings: {
            configurations: ['bash'],
            structure: {
                environment_readers: ['root-gone.sh'],
            },
            scope: [
                {
                    path: 'app',
                    structure: {
                        environment_readers: ['kept.sh', 'gone.sh'],
                    },
                },
                {
                    path: 'app/deep',
                    structure: {
                        environment_readers: ['kept.sh', 'gone.sh'],
                    },
                },
            ],
        },
        unmatched: [
            ['root-gone.sh', 'structure.environment_readers'],
            ['app/gone.sh', 'scope.0.structure.environment_readers'],
            ['app/deep/gone.sh', 'scope.1.structure.environment_readers'],
        ],
    },
    {
        name: 'scope paths audit absent folders, and a trailing slash names the folder',
        files: { 'app/deep/kept.sh': 'echo kept\n' },
        settings: {
            configurations: ['bash'],
            scope: [{ path: 'app' }, { path: 'app/deep/' }, { path: 'absent' }, { path: 'absent/nested' }],
        },
        unmatched: [
            ['absent', 'scope.2.path'],
            ['absent/nested', 'scope.3.path'],
        ],
    },
    {
        name: 'future destinations and URL patterns are not source selectors',
        files: { 'src/kept.txt': 'kept\n' },
        settings: {
            configurations: ['site', 'supabase', 'docs'],
            site: { build_folder: 'future/site' },
            supabase: { types_file: 'future/types.ts' },
            docs: {
                allowed_urls: {
                    value: ['https://example.com/**'],
                    reason: 'A separate network pipeline validates these targets.',
                },
            },
        },
        unmatched: [],
    },
    {
        name: 'a document that names a path does not make it tracked',
        files: { 'docs/guide.md': 'The runner writes `.reports/output.json`.\n' },
        settings: {
            configurations: ['docs', 'structure', 'nextjs'],
            command_check: [
                { id: 'reports/collect', command: ['echo'], stage: 'commit', paths: ['.reports/command.json'] },
            ],
            ignore: [
                {
                    check: 'docs/lychee',
                    paths: ['.reports/output.json', '.reports/unused.json'],
                    reason: 'An obsolete source exclusion.',
                },
            ],
        },
        unmatched: [
            ['.reports/command.json', '[[command_check]]'],
            ['.reports/output.json', '[[ignore]]'],
            ['.reports/unused.json', '[[ignore]]'],
        ],
    },
    {
        name: 'an import rule path that matches only names that start with a dot',
        files: { 'tools/.config/lint.sh': 'echo lint\n', 'src/kept.txt': 'kept\n' },
        settings: {
            configurations: ['bash'],
            import_rule: [{ name: 'tools', paths: ['tools/**', 'tools/.config/**'] }],
        },
        unmatched: [['tools/**', '[[import_rule]]']],
    },
] as const;
