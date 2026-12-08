import type { FixLine, AgentStep, TimelineRow, SetupLanguage } from '#docs/types/mocks.ts';

// agents mocks
// The managed block that gspot writes into AGENTS.md for a TypeScript project, up to its list of rules. The page reads
// the sentence of each rule from its rule file.
export const AGENTS_FILE = {
    name: 'AGENTS.md',
    label: 'The first lines of AGENTS.md',
    copyLabel: 'Copy these lines of AGENTS.md',
    opening: [
        '<!-- >>> gspot managed >>> -->',
        '',
        '# Rules',
        '',
        'Read `.gspot/rules/WORKING.md` and `.gspot/rules/WRITING.md` first.',
        'Read a rule below when its sentence fits your task.',
        'A more specific rule wins over a general one.',
        '',
    ],
    rules: [
        '.gspot/rules/COMMENTS.md',
        '.gspot/rules/ERRORS.md',
        '.gspot/rules/GIT.md',
        '.gspot/rules/JAVASCRIPT.md',
        '.gspot/rules/NAMING.md',
        '.gspot/rules/SECURITY.md',
        '.gspot/rules/TESTING.md',
        '.gspot/rules/TYPESCRIPT.md',
    ],
    // The view breaks the Markdown into lines this wide, so each line fits the window on a desktop, and shows at most
    // this many lines.
    width: 56,
    lines: 16,
} as const;
export const AGENT_SESSION = {
    app: 'Claude Code',
    request: 'Add a CSV export to the orders API.',
    steps: [
        { verb: 'Read', target: 'AGENTS.md' },
        { verb: 'Read', target: '.gspot/rules/TYPESCRIPT.md' },
        { verb: 'Edit', target: 'src/orders.ts', change: { added: 18, removed: 2 } },
        { verb: 'Run', target: 'gspot check --staged --only commit', command: true },
    ],
    result: { state: 'passed', text: '41 checks' },
    prompt: 'Ask Claude Code',
} as const satisfies {
    app: string;
    request: string;
    steps: readonly AgentStep[];
    result: { state: 'passed'; text: string };
    prompt: string;
};

// checks mocks
export const COMMIT_TIMELINE = [
    {
        state: 'blocked',
        time: '11:42:08',
        message: 'Add order export',
        details: [
            [
                { label: 'in', chip: 'src/orders.ts:42' },
                { label: 'rule', chip: 'no-floating-promises' },
            ],
        ],
    },
    {
        state: 'fixed',
        time: '11:42:31',
        message: 'gspot check --fix',
        command: true,
        details: [[{ label: 'on', chip: '3 files' }]],
    },
    {
        state: 'passed',
        time: '11:42:47',
        message: 'Add order export',
        details: [[{ label: 'commit', chip: 'a1f3e29' }]],
    },
] as const satisfies readonly TimelineRow[];
// The lines run down to the caption of the card, and fade on the way.
export const FIX_STREAM = {
    command: 'gspot check --fix',
    run: 'Run',
    state: 'fixed',
    label: 'Files that gspot check --fix fixed',
    lines: [
        { file: 'src/orders.ts', tool: 'prettier' },
        { file: 'src/api/routes.ts', tool: 'eslint' },
        { file: 'src/api/export.ts', tool: 'eslint' },
        { file: 'src/orders/csv.ts', tool: 'prettier' },
        { file: 'tests/orders.test.ts', tool: 'prettier' },
        { file: 'README.md', tool: 'markdownlint' },
        { file: 'src/api/auth.ts', tool: 'eslint' },
        { file: 'docs/export.md', tool: 'markdownlint' },
    ],
} as const satisfies { command: string; run: string; state: string; label: string; lines: readonly FixLine[] };

// example section
export const CAUGHT_EXAMPLE = {
    added: { file: 'docs/package.json', table: 'dependencies', name: 'mermaid-isomorphic', version: '3.1.0' },
    pulled: { name: 'katex', version: '0.16.47' },
    check: 'dependencies/osv-scanner',
    lockfile: 'bun.lock',
    advisory: 'GHSA-238p-pmpm-9mq7',
    summary: 'Existing prototype pollution can bypass trust restrictions',
    fix: { file: 'package.json', table: 'overrides', name: 'katex', version: '0.18.11' },
    fixedIn: '0.18.2',
} as const;

// record mocks
export const IGNORE_FILE = {
    name: 'gspot.toml',
    label: 'Two ignores in gspot.toml, each with a reason',
    copyLabel: 'Copy the ignores',
    markedKeys: ['reason'],
    code: `[[ignore]]
check = "javascript/eslint"
rule = "no-console"
paths = ["scripts/**"]
reason = "Scripts print their results to the terminal."

[[ignore]]
check = "dependencies/osv-scanner"
rule = "GHSA-3g3m-2fjr-6pw4"
reason = "No dependency passes an AbortSignal to glob."`,
} as const;

// setup mocks
// Each stack shows the gspot.toml that gspot init writes for it. The format values stand for settings that init copies
// from an existing Prettier or Ruff config.
export const SETUP_LANGUAGES = [
    {
        key: 'typescript',
        name: 'TypeScript',
        logo: 'typescript',
        frameworks: [
            {
                key: 'node',
                name: 'Node.js',
                settings: {
                    configurations: ['typescript', 'vitest'],
                    tables: { format: { indent_width: 2, print_width: 100 } },
                },
            },
            {
                key: 'nextjs',
                name: 'Next.js',
                settings: {
                    configurations: ['typescript', 'nextjs', 'react', 'react-dom'],
                    tables: {
                        format: { indent_width: 2, print_width: 100, semicolons: false },
                        javascript: { import_extension: 'extensionless' },
                    },
                },
            },
            {
                key: 'react',
                name: 'React',
                settings: {
                    configurations: ['typescript', 'react', 'react-dom', 'css', 'vitest'],
                    tables: { format: { indent_width: 2 }, javascript: { import_extension: 'extensionless' } },
                },
            },
            {
                key: 'astro',
                name: 'Astro',
                settings: {
                    configurations: ['typescript', 'astro', 'css'],
                    tables: { format: { indent_width: 2 }, javascript: { import_extension: 'extensionless' } },
                },
            },
            {
                key: 'svelte',
                name: 'Svelte',
                settings: {
                    configurations: ['typescript', 'svelte', 'css'],
                    tables: { format: { indent_width: 2 }, javascript: { import_extension: 'extensionless' } },
                },
            },
            {
                key: 'vue',
                name: 'Vue',
                settings: {
                    configurations: ['typescript', 'vue', 'css'],
                    tables: { format: { indent_width: 2 }, javascript: { import_extension: 'extensionless' } },
                },
            },
        ],
    },
    {
        key: 'python',
        name: 'Python',
        logo: 'python',
        frameworks: [
            {
                key: 'django',
                name: 'Django',
                settings: {
                    configurations: ['python', 'django', 'pytest'],
                    tables: { format: { print_width: 88 }, python: { docstring_convention: 'google' } },
                },
            },
            {
                key: 'fastapi',
                name: 'FastAPI',
                settings: { configurations: ['python', 'fastapi', 'pytest'], tables: { format: { print_width: 88 } } },
            },
            {
                key: 'flask',
                name: 'Flask',
                settings: { configurations: ['python', 'flask', 'pytest'], tables: { format: { print_width: 88 } } },
            },
        ],
    },
    {
        key: 'swift',
        name: 'Swift',
        logo: 'swift',
        frameworks: [{ key: 'swift', name: 'Swift', settings: { configurations: ['swift', 'xcode'] } }],
    },
    {
        key: 'sql',
        name: 'SQL',
        logo: 'postgresql',
        frameworks: [
            {
                key: 'postgres',
                name: 'Postgres',
                settings: { configurations: ['sql', 'postgres'], tables: { postgres: { client_schemas: ['public'] } } },
            },
            {
                key: 'supabase',
                name: 'Supabase',
                settings: {
                    configurations: ['typescript', 'sql', 'postgres', 'supabase'],
                    tables: { postgres: { client_schemas: ['public'] } },
                },
            },
        ],
    },
    {
        key: 'shell',
        name: 'Shell',
        logo: 'gnubash',
        frameworks: [
            {
                key: 'bash',
                name: 'Bash',
                settings: { configurations: ['bash'], tables: { format: { indent_width: 2 } } },
            },
        ],
    },
    {
        key: 'docker',
        name: 'Docker',
        logo: 'docker',
        frameworks: [{ key: 'docker', name: 'Docker', settings: { configurations: ['docker'] } }],
    },
    {
        key: 'yaml',
        name: 'YAML',
        logo: 'yaml',
        frameworks: [
            { key: 'github-actions', name: 'GitHub Actions', settings: { configurations: ['github-actions'] } },
        ],
    },
] as const satisfies readonly SetupLanguage[];
