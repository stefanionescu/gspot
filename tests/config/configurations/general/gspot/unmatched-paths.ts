export const EXTGLOB_SCOPE_TABLES = `[[scope.format.override]]
paths = ["!(generated)/**"]
quotes = "single"
`;
export const FOLDERS_ONLY_RULE_SAMPLE = {
    files: { 'src/lib/value.ts': 'export const value = 1;\n' },
    tables: `[[import_rule]]
name = "library"
paths = ["src/*"]
`,
    message: 'src/* under [[import_rule]] matches no tracked file.',
} as const;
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
        name: 'scope paths audit absent folders',
        files: { 'app/deep/kept.sh': 'echo kept\n' },
        settings: {
            configurations: ['bash'],
            scope: [{ path: 'app' }, { path: 'app/deep' }, { path: 'absent' }, { path: 'absent/nested' }],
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
