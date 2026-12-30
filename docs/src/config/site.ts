import type { LogoName } from '#docs/types/frame.ts';
import cliPackage from '#cli-package' with { type: 'json' };

// canvas
// The logo contrast and the web manifest read a literal color, so this repeats the canvas of src/styles/tokens.css.
export const CANVAS_COLOR = '#06070a';

// code blocks
// A shell block without a file name is labeled as a terminal, as the window of the site pages labels it.
export const CODE_LANGUAGE_TITLES = { shell: 'Terminal' } as const;

// code theme
// One grayscale theme serves the file views of the site pages and the code blocks of the docs, with a light variant for
// the light docs theme. Shiki and Expressive Code read literal colors, so these repeat the window and code colors of
// src/styles/tokens.css.
export const CODE_THEME = {
    name: 'gspot-grayscale',
    type: 'dark' as const,
    colors: { 'editor.background': '#0b0c0f', 'editor.foreground': '#ffffffeb' },
    tokenColors: [
        {
            scope: ['comment', 'punctuation', 'meta.brace', 'keyword.operator'],
            settings: { foreground: '#ffffff80' },
        },
        {
            scope: ['keyword', 'storage', 'entity.name.tag', 'variable.other.key', 'support.type.property-name'],
            settings: { foreground: '#ffffff9e' },
        },
        {
            scope: [
                'string',
                'constant',
                'entity.name.section',
                'markup.heading',
                'punctuation.definition.string',
                'punctuation.definition.section',
                'punctuation.definition.heading',
            ],
            settings: { foreground: '#ffffffeb' },
        },
    ],
};
export const CODE_THEME_LIGHT = {
    ...CODE_THEME,
    name: 'gspot-grayscale-light',
    type: 'light' as const,
    colors: { 'editor.background': '#fafafa', 'editor.foreground': '#000000e0' },
    tokenColors: CODE_THEME.tokenColors.map(({ scope, settings }) => ({
        scope,
        settings: { foreground: settings.foreground.replace('#ffffff', '#000000') },
    })),
};

// docs footer
export const DOCS_FOOTER_LABELS = { edit: 'Edit on GitHub', version: 'Version' } as const;

// head
// The meta tags that hold the description of a page.
export const DESCRIPTION_META: ReadonlySet<string> = new Set(['description', 'og:description']);

// html escapes
export const HTML_ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
export const HTML_SPECIAL_CHARACTER = /[&<>]/gu;

// inline code
// A code span may break at a space, and after a slash or a comma, such as between the folders of a path, the parts of a
// check ID, or the items of a list. A browser also breaks a line after a hyphen, so a part with a hyphen keeps to one
// line when it fits on a phone.
export const CODE_SEGMENT_CLASS = 'code-segment';
export const CODE_SEGMENT_END = /(?<=[/,])/u;
export const CODE_SEGMENT_HYPHEN = '-';
export const CODE_SEGMENT_MAX_LENGTH = 32;
export const CODE_WRAP_CHARACTER = /[\s/,-]/u;

// inline text
export const INLINE_CODE_SPAN = /(`[^`]+`)/u;

// integration guides
export const GUIDE_GROUPS = [
    {
        title: 'Languages',
        guides: [
            { slug: 'bash', name: 'Bash', logo: 'gnubash' },
            { slug: 'css', name: 'CSS', logo: 'css' },
            { slug: 'html', name: 'HTML', logo: 'html5' },
            { slug: 'javascript-typescript', name: 'JavaScript and TypeScript', logo: 'typescript' },
            { slug: 'markdown', name: 'Markdown', logo: 'markdown' },
            { slug: 'python', name: 'Python', logo: 'python', page: true },
            { slug: 'sql', name: 'SQL', logo: 'sql' },
            { slug: 'swift', name: 'Swift', logo: 'swift', page: true },
        ],
    },
    {
        title: 'Frameworks and libraries',
        guides: [
            { slug: 'astro', name: 'Astro', logo: 'astro', page: true },
            { slug: 'django', name: 'Django', logo: 'django', page: true },
            { slug: 'expo', name: 'Expo', logo: 'expo' },
            { slug: 'express', name: 'Express', logo: 'express' },
            { slug: 'fastapi', name: 'FastAPI', logo: 'fastapi', page: true },
            { slug: 'flask', name: 'Flask', logo: 'flask' },
            { slug: 'nestjs', name: 'NestJS', logo: 'nestjs' },
            { slug: 'nextjs', name: 'Next.js', logo: 'nextdotjs', page: true },
            { slug: 'react', name: 'React', logo: 'react', page: true },
            { slug: 'react-native', name: 'React Native', logo: 'react' },
            { slug: 'svelte', name: 'Svelte', logo: 'svelte', page: true },
            { slug: 'vue', name: 'Vue', logo: 'vuedotjs', page: true },
        ],
    },
    {
        title: 'Databases',
        guides: [{ slug: 'postgres', name: 'PostgreSQL', logo: 'postgresql', page: true }],
    },
    {
        title: 'Platforms',
        guides: [
            { slug: 'cloudflare', name: 'Cloudflare', logo: 'cloudflare' },
            { slug: 'supabase', name: 'Supabase', logo: 'supabase', page: true },
        ],
    },
    {
        title: 'Infrastructure',
        guides: [
            { slug: 'docker', name: 'Docker', logo: 'docker', page: true },
            { slug: 'github-actions', name: 'GitHub Actions', logo: 'githubactions', page: true },
        ],
    },
] as const;
export const GUIDE_LINKS = GUIDE_GROUPS.map(({ title, guides }) => ({
    title,
    links: guides.map(({ slug, name, logo }) => ({ href: `/docs/${slug}/`, label: name, logo })),
}));

// mermaid diagrams
// Mermaid computes its derived colors from literal values, so these repeat the dark colors of src/styles/tokens.css,
// mixed onto the canvas.
export const MERMAID_THEME = {
    background: '#06070a',
    mainBkg: '#141518',
    primaryColor: '#141518',
    primaryTextColor: '#ebebec',
    primaryBorderColor: '#5e5f61',
    secondaryColor: '#0f1013',
    tertiaryColor: '#0f1013',
    lineColor: '#a1a2a3',
    textColor: '#ebebec',
    edgeLabelBackground: '#06070a',
    clusterBkg: '#0f1013',
    clusterBorder: '#2f3033',
} as const;

// open graph
// Each page names its Open Graph image after its path, in the folder that the build writes.
export const OPEN_GRAPH = { folder: '/og/', extension: '.png', width: 1200, height: 630 } as const;
// The code line of an image: an integration page adds its configuration, a release entry scans with that version, and
// every other page scans with the latest one.
export const OPEN_GRAPH_CODE = {
    integration: 'gspot add <slug>',
    page: `npx ${cliPackage.name} scan`,
    release: `npx ${cliPackage.name}@<version> scan`,
} as const;
// A card takes the H1 of its page, with its line breaks and without its other markup.
export const OPEN_GRAPH_HEADING = /<h1\b[^>]*>(?<heading>.*?)<\/h1>/su;
export const OPEN_GRAPH_IMAGE_META = /<meta property="og:image" content="(?<url>[^"]+)"/u;
export const OPEN_GRAPH_LINE_BREAK = /<br\b[^>]*>/gu;
export const OPEN_GRAPH_MARKUP = /<[^<>]+>/gu;
// The build draws this many images at once, each in its own tab of one browser.
export const OPEN_GRAPH_TABS = 6;

// page dates
// The log of the whole repository names each file of each commit, which takes a few megabytes.
export const GIT_LOG_BYTES = 64 * 1024 * 1024;
// The sitemap dates a page by the newest commit that changed one of its sources. The first route that matches the page
// names them, from the root folder of the repository. A source that ends with a slash names a folder, `*` stands for one
// folder name, and `<name>` for the part of the path that the route captures as name.
export const PAGE_SOURCES: ReadonlyArray<{ route: RegExp; sources: readonly string[] }> = [
    { route: /^\/$/u, sources: ['docs/src/pages/index.astro', 'docs/src/config/home/', 'docs/src/components/home/'] },
    {
        route: /^\/(?<page>hooks|agents|checks|ci)\/$/u,
        sources: ['docs/src/pages/<page>.astro', 'docs/src/config/features/'],
    },
    {
        route: /^\/changelog\/$/u,
        sources: ['docs/src/pages/changelog/index.astro', 'docs/src/config/changelog.ts', 'CHANGELOG.md'],
    },
    {
        route: /^\/changelog\/[^/]+\/$/u,
        sources: ['docs/src/pages/changelog/[version].astro', 'docs/src/config/changelog.ts', 'CHANGELOG.md'],
    },
    {
        route: /^\/docs\/reference\/commands\/$/u,
        sources: [
            'docs/src/reference/commands.ts',
            'packages/cli/src/main.ts',
            'packages/cli/src/commands/',
            'packages/cli/src/config/commands/',
        ],
    },
    {
        route: /^\/docs\/reference\/gspot-toml\/$/u,
        sources: ['docs/src/reference/settings.ts', 'packages/cli/src/settings/', 'packages/cli/src/schemas/settings/'],
    },
    {
        route: /^\/docs\/reference\/checks\/$/u,
        sources: ['docs/src/reference/checks.ts', 'packages/cli/src/configurations/*/*/manifest.toml'],
    },
    {
        route: /^\/docs\/reference\/configurations\/$/u,
        sources: ['docs/src/reference/configurations.ts', 'packages/cli/src/configurations/*/*/manifest.toml'],
    },
    {
        route: /^\/docs\/reference\/configurations\/(?<name>[^/]+)\/$/u,
        sources: ['docs/src/reference/configurations.ts', 'packages/cli/src/configurations/*/<name>/'],
    },
    {
        route: /^\/docs\/reference\/eslint-plugin\/$/u,
        sources: ['docs/src/reference/eslint-plugin.ts', 'packages/eslint-plugin/src/rules/'],
    },
    {
        route: /^\/docs\/reference\/eslint-plugin\/(?<topic>[^/]+)\/$/u,
        sources: ['docs/src/reference/eslint-plugin.ts', 'packages/eslint-plugin/src/rules/<topic>/'],
    },
    { route: /^\/docs\/$/u, sources: ['docs/src/content/docs/docs/index.md', 'docs/src/content/docs/docs/index.mdx'] },
    {
        route: /^\/docs\/(?<page>.+)\/$/u,
        sources: ['docs/src/content/docs/docs/<page>.md', 'docs/src/content/docs/docs/<page>.mdx'],
    },
    {
        route: /^\/[^/]+\/$/u,
        sources: [
            'docs/src/pages/[integration].astro',
            'docs/src/config/integrations.ts',
            'docs/src/config/integration/',
            'docs/src/reference/integrations.ts',
        ],
    },
];
export const SOURCE_GROUP = /<(\w+)>/gu;
export const SOURCE_PATTERN_SPECIAL = /[.+?^${}()|[\]\\]/gu;

// page title
// Starlight links the table of contents to the page title by this id.
export const PAGE_TITLE_ID = '_top';

// scroll boxes
export const COMMAND_TABLE_PURPOSES = new Map([
    ['Argument', 'arguments'],
    ['Exit code', 'exit codes'],
    ['Option', 'options'],
]);
export const MIGRATION_TABLE_NAMES = new Map([
    ['Group', 'Lint rule groups'],
    ['Tool', 'Matching lint settings'],
]);
// The fade script marks the side of a box that has more content.
export const SCROLL_FADE_CLASS = 'scroll-fade';
export const TABLE_BOX_CLASS = 'table-scroll';
export const TABLE_HEADING_TAGS: ReadonlySet<string> = new Set(['h2', 'h3', 'h4', 'h5', 'h6']);

// sidebar
export const SIDEBAR = [
    {
        label: 'Getting started',
        items: [
            { slug: 'docs' },
            { slug: 'docs/quickstart' },
            { slug: 'docs/install' },
            { slug: 'docs/concepts' },
            { slug: 'docs/compare' },
        ],
    },
    {
        label: 'Using gspot',
        items: [
            { slug: 'docs/run-checks' },
            { slug: 'docs/hooks' },
            { slug: 'docs/ci' },
            { slug: 'docs/coding-agents' },
            { slug: 'docs/editors' },
            { slug: 'docs/troubleshooting' },
        ],
    },
    {
        label: 'Configuration',
        items: [
            { slug: 'docs/gspot-toml' },
            { slug: 'docs/lint-rules' },
            { slug: 'docs/ignore' },
            { slug: 'docs/import-rules' },
            { slug: 'docs/command-checks' },
            { slug: 'docs/monorepos' },
        ],
    },
    ...GUIDE_GROUPS.map(({ title, guides }) => ({
        label: title,
        items: guides.map(({ slug }) => ({ slug: `docs/${slug}` })),
    })),
    {
        label: 'Project checks',
        items: [
            { slug: 'docs/security' },
            { slug: 'docs/dependencies' },
            { slug: 'docs/licenses' },
            { slug: 'docs/testing' },
            { slug: 'docs/site' },
            { slug: 'docs/spelling' },
            { slug: 'docs/prose' },
        ],
    },
    {
        label: 'Migration and upgrades',
        items: [{ slug: 'docs/migrate' }, { slug: 'docs/copy-settings' }, { slug: 'docs/upgrade' }],
    },
    {
        label: 'Reference',
        items: [
            { slug: 'docs/reference/commands/index' },
            { slug: 'docs/reference/checks/index' },
            { slug: 'docs/reference/gspot-toml/index' },
            { slug: 'docs/reference/eslint-plugin/index', label: 'ESLint plugin' },
            { slug: 'docs/reference/configurations/index' },
            { slug: 'docs/reference/json-output' },
            { slug: 'docs/reference/generated-files' },
        ],
    },
];
export const SIDEBAR_LOGOS: Readonly<Record<string, LogoName>> = Object.fromEntries(
    GUIDE_LINKS.flatMap(({ links }) => links.map(({ href, logo }) => [href, logo])),
);

// site icons
export const FAVICON = '/favicon.ico';
export const SITE_ICONS = [
    { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
    { rel: 'manifest', href: '/manifest.webmanifest' },
] as const;

// site identity
export const SITE_TITLE = 'gspot';
export const TITLE_DELIMITER = '|';

// site links
export const REPOSITORY_URL = cliPackage.repository.url.replace(/^git\+/u, '').replace(/\.git$/u, '');
export const EDIT_URL = `${REPOSITORY_URL}/edit/main/docs/`;
export const NPM_URL = `https://www.npmjs.com/package/${cliPackage.name}`;
export const RELEASES_URL = `${REPOSITORY_URL}/releases`;

// theme switch
export const THEME_CHOICES = [
    { value: 'system', label: 'System theme', icon: 'monitor' },
    { value: 'light', label: 'Light theme', icon: 'sun' },
    { value: 'dark', label: 'Dark theme', icon: 'moon' },
] as const;
export const THEME_SWITCH_LABEL = 'Theme';
