// integration guides
export const GUIDE_GROUPS = [
    {
        title: 'Languages',
        guides: [
            { slug: 'bash', name: 'Bash', logo: 'gnubash' },
            { slug: 'css', name: 'CSS', logo: 'css' },
            { slug: 'html', name: 'HTML', logo: 'html5' },
            {
                slug: 'javascript-typescript',
                name: 'JavaScript and TypeScript',
                logo: 'typescript',
                // The two languages share a guide but have separate landing pages.
                pages: [
                    { slug: 'javascript', name: 'JavaScript', logo: 'javascript' },
                    { slug: 'typescript', name: 'TypeScript', logo: 'typescript' },
                ],
            },
            { slug: 'markdown', name: 'Markdown', logo: 'markdown' },
            { slug: 'python', name: 'Python', logo: 'python' },
            { slug: 'sql', name: 'SQL', logo: 'sql' },
            { slug: 'swift', name: 'Swift', logo: 'swift' },
        ],
    },
    {
        title: 'Frameworks and libraries',
        guides: [
            { slug: 'astro', name: 'Astro', logo: 'astro' },
            { slug: 'django', name: 'Django', logo: 'django' },
            { slug: 'expo', name: 'Expo', logo: 'expo' },
            { slug: 'express', name: 'Express', logo: 'express' },
            { slug: 'fastapi', name: 'FastAPI', logo: 'fastapi' },
            { slug: 'flask', name: 'Flask', logo: 'flask' },
            { slug: 'nestjs', name: 'NestJS', logo: 'nestjs' },
            { slug: 'nextjs', name: 'Next.js', logo: 'nextdotjs' },
            { slug: 'react', name: 'React', logo: 'react' },
            { slug: 'react-native', name: 'React Native', logo: 'react' },
            { slug: 'svelte', name: 'Svelte', logo: 'svelte' },
            { slug: 'vue', name: 'Vue', logo: 'vuedotjs' },
        ],
    },
    {
        title: 'Databases',
        guides: [{ slug: 'postgres', name: 'PostgreSQL', logo: 'postgresql' }],
    },
    {
        title: 'Platforms',
        guides: [
            { slug: 'cloudflare', name: 'Cloudflare', logo: 'cloudflare' },
            { slug: 'supabase', name: 'Supabase', logo: 'supabase' },
        ],
    },
    {
        title: 'Infrastructure',
        guides: [
            { slug: 'docker', name: 'Docker', logo: 'docker' },
            { slug: 'github-actions', name: 'GitHub Actions', logo: 'githubactions' },
        ],
    },
] as const;
export const GUIDE_LINKS = GUIDE_GROUPS.map(({ title, guides }) => ({
    title,
    links: guides.map(({ slug, name, logo }) => ({ href: `/docs/${slug}/`, label: name, logo })),
}));
export const GUIDES_BY_PATH = new Map(
    GUIDE_LINKS.flatMap(({ links }) => links.map((link) => [link.href, link] as const)),
);

// integration sections
// A setting shows the first sentence of its description.
export const FIRST_SENTENCE = /^.*?\.(?=\s|$)/u;
export const INTEGRATION_SECTIONS = {
    hero: {
        guide: '{name} guide',
        installMenu: 'hero-install-menu',
    },
    setup: {
        title: 'Project settings',
        text: 'gspot looks for {detects} during setup. The example shows which settings enable these checks.',
        file: 'gspot.toml',
        fileLabel: 'gspot.toml for {name}',
        copyLabel: 'Copy gspot.toml',
        checksLabel: 'The checks that this gspot.toml turns on',
        levelLabel: 'all',
    },
    timeline: {
        text: 'The `{hook}` hook stops the {stage} when a check fails. {fix} Then retry the {stage}.',
        label: 'Example of a failed {stage} and a successful retry',
        blockedTime: '09:14:02',
        passedTime: '09:21:37',
        commit: 'c41d2a7',
        fileLabel: 'in',
        ruleLabel: 'rule',
        commitLabel: 'commit',
        stages: {
            commit: { title: 'Fix a blocked commit', hook: 'pre-commit' },
            push: { title: 'Fix a blocked push', hook: 'pre-push' },
        },
    },
    examples: {
        title: 'Example findings',
        text: 'Run `gspot explain <check>` to see why a check failed and how to fix it.',
        windowTitle: 'gspot explain',
        label: 'Examples of findings for {name}',
        more: 'Show all examples',
    },
    lint: {
        title: 'ESLint rules',
        text: 'To change an ESLint rule, set its options under `tools.eslint.rules` in `gspot.toml`.',
        windowTitle: 'ESLint',
        label: 'ESLint plugins and rules for {name}',
        groups: { plugins: 'Plugins', added: 'Rules that gspot adds', off: 'Rules turned off' },
        more: {
            plugins: 'See all {name} plugins',
            added: 'See all added {name} rules',
            off: 'See all disabled {name} rules',
        },
    },
    semgrep: {
        title: 'Semgrep rules',
        text: 'On macOS and Linux, gspot runs these rules before you push. Run `gspot check --only security/semgrep` to check the code yourself.',
        windowTitle: 'security/semgrep',
        label: 'Semgrep rules for {name}',
        more: 'Show all Semgrep rules',
    },
    rules: {
        title: 'Agent rules',
        text: '`AGENTS.md` tells your agent when to read `.gspot/rules/{file}`.',
        copyLabel: 'Copy {file}',
        fileLabel: 'The first lines of {file}',
    },
    settings: {
        title: 'Change a setting',
        text: 'Run `gspot set <setting> <value>` to change a setting. Use `--reason` to explain a change that weakens a check.',
        more: 'See all {name} settings',
    },
    level: {
        title: 'Stricter checks',
        text: 'Run `gspot set level all` to enable these checks.',
        singleRule: '`{rule}`',
        rules: '{count}\u{A0}rules, such as `{rule}`.',
        tools: { eslint: 'ESLint', ruff: 'Ruff' },
        more: 'Show all stricter checks',
    },
    tools: {
        title: 'Tools and versions',
        text: 'Run `gspot install` to install the pinned versions. If a tool has no pinned version, install it separately.',
        unpinned: 'not pinned',
        more: 'See all {name} tools',
    },
    columns: {
        title: 'Related guides',
        quickstart: {
            title: 'Quickstart',
            text: 'Preview changes on a copy before installing gspot.',
            link: 'Quickstart',
        },
        docs: {
            text: 'Find the files gspot reads and the settings you can change.',
        },
        checks: {
            title: 'Checks',
            text: 'Look up when each check runs and what it reports.',
            link: 'Checks reference',
        },
    },
} as const;
// A list of the page shows at most this many rows, then counts the rest.
export const LIST_ROWS = 6;
// The sections beside a mock alternate between the two sides of the page.
export const SPLIT_SIDES = 2;

// integrations
const INTEGRATION_GROUPS = GUIDE_GROUPS.map(({ title, guides }) => ({
    title,
    entries: guides.flatMap((guide) => {
        const pages = 'pages' in guide ? guide.pages : [guide];
        return pages.map((page) => ({ ...page, guide: guide.slug }));
    }),
}));
export const INTEGRATIONS = INTEGRATION_GROUPS.flatMap(({ entries }) => entries);
export const INTEGRATION_LINKS = INTEGRATION_GROUPS.map(({ title, entries }) => ({
    title,
    links: entries.map(({ name, logo, slug }) => ({ label: name, logo, href: `/${slug}/` })),
}));

// rule excerpt
// A rule file excerpt shows at most this many of its first lines, rewrapped to this many characters so a window shows
// each line whole.
export const RULE_EXCERPT = { lines: 18, width: 56 } as const;
export const RULE_FILE_FOLDER = '.gspot/rules/';
