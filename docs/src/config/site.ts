import cliPackage from '#cli-package' with { type: 'json' };

// canvas
// The logo contrast reads a literal color, so this repeats the canvas of src/styles/tokens.css.
export const CANVAS_COLOR = '#06070a';

// code theme
// One grayscale theme serves the file views of the site pages and the code blocks of the docs. Shiki and Expressive
// Code read literal colors, so these repeat the window and code colors of src/styles/tokens.css.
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

// html escapes
export const HTML_ESCAPES: Readonly<Record<string, string>> = { '&': '&amp;', '<': '&lt;', '>': '&gt;' };
export const HTML_SPECIAL_CHARACTER = /[&<>]/gu;

// inline text
export const INLINE_CODE_SPAN = /(`[^`]+`)/u;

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

// palette
// Mermaid computes its derived colors from literal values, so these repeat the colors of src/theme.css.
export const PALETTE = {
    light: {
        accent: '#2457ff',
        'accent-low': '#edf1ff',
        black: '#fafafa',
        'gray-3': '#606060',
        'gray-4': '#a3a3a3',
        'gray-6': '#f5f5f5',
        white: '#141b30',
    },
    dark: {
        accent: '#88a5ff',
        'accent-low': '#192754',
        black: '#0b1020',
        'gray-3': '#a3a3a3',
        'gray-4': '#525252',
        'gray-6': '#141b30',
        white: '#fafafa',
    },
} as const;

// readme opening
export const README_OPENING_BLOCKS = 2;

// sidebar
export const SIDEBAR = [
    {
        label: 'Start',
        collapsed: false,
        items: [
            { slug: 'docs/quickstart' },
            { slug: 'docs/concepts' },
            { slug: 'docs/install' },
            { slug: 'docs/migrate' },
            { slug: 'docs/copy-settings' },
            { slug: 'docs/upgrade' },
        ],
    },
    {
        label: 'Use',
        collapsed: false,
        items: [
            { slug: 'docs/run-checks' },
            { slug: 'docs/ignore' },
            { slug: 'docs/hooks' },
            { slug: 'docs/ci' },
            { slug: 'docs/coding-agents' },
            { slug: 'docs/editors' },
            { slug: 'docs/troubleshooting' },
        ],
    },
    {
        label: 'Configure',
        collapsed: false,
        items: [
            { slug: 'docs/gspot-toml' },
            { slug: 'docs/lint-rules' },
            { slug: 'docs/import-rules' },
            { slug: 'docs/command-checks' },
            { slug: 'docs/monorepos' },
        ],
    },
    {
        label: 'Languages',
        collapsed: false,
        items: [
            { slug: 'docs/javascript-typescript' },
            { slug: 'docs/python' },
            { slug: 'docs/swift' },
            { slug: 'docs/css' },
            { slug: 'docs/bash' },
            { slug: 'docs/html' },
            { slug: 'docs/markdown' },
            { slug: 'docs/sql' },
        ],
    },
    {
        label: 'Frameworks',
        collapsed: false,
        items: [
            { slug: 'docs/astro' },
            { slug: 'docs/django' },
            { slug: 'docs/expo' },
            { slug: 'docs/express' },
            { slug: 'docs/fastapi' },
            { slug: 'docs/flask' },
            { slug: 'docs/nestjs' },
            { slug: 'docs/nextjs' },
            { slug: 'docs/react' },
            { slug: 'docs/react-native' },
            { slug: 'docs/svelte' },
            { slug: 'docs/vue' },
        ],
    },
    {
        label: 'Topics',
        collapsed: false,
        items: [
            { slug: 'docs/security' },
            { slug: 'docs/dependencies' },
            { slug: 'docs/licenses' },
            { slug: 'docs/testing' },
            { slug: 'docs/spelling' },
            { slug: 'docs/prose' },
            { slug: 'docs/site' },
        ],
    },
    {
        label: 'Reference',
        collapsed: false,
        items: [
            { slug: 'docs/reference/commands/index' },
            { slug: 'docs/reference/gspot-toml/index', label: 'Settings' },
            { slug: 'docs/reference/configurations/index' },
            { slug: 'docs/reference/checks/index' },
            { slug: 'docs/reference/eslint-plugin/index', label: 'ESLint plugin' },
            { slug: 'docs/reference/json-output' },
            { slug: 'docs/reference/generated-files' },
        ],
    },
];
export const WIDE_SCREEN_QUERY = '(min-width: 50em)';

// site icons
export const FAVICON = '/favicon.ico';
export const SITE_ICONS = [
    { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
    { rel: 'manifest', href: '/manifest.webmanifest' },
] as const;

// site identity
export const SITE_TITLE = 'gspot';

// site links
export const REPOSITORY_URL = cliPackage.repository.url.replace(/^git\+/u, '').replace(/\.git$/u, '');
export const EDIT_URL = `${REPOSITORY_URL}/edit/main/docs/`;
export const NPM_URL = `https://www.npmjs.com/package/${cliPackage.name}`;
export const RELEASES_URL = `${REPOSITORY_URL}/releases`;

// social images
export const SECTION_IMAGES = new Map([
    ['start', { name: 'Start', path: '/social/start.png' }],
    ['use', { name: 'Use', path: '/social/use.png' }],
    ['configure', { name: 'Configure', path: '/social/configure.png' }],
    ['languages', { name: 'Languages', path: '/social/languages.png' }],
    ['frameworks', { name: 'Frameworks', path: '/social/frameworks.png' }],
    ['topics', { name: 'Topics', path: '/social/topics.png' }],
    ['reference', { name: 'Reference', path: '/social/reference.png' }],
]);
export const SECTION_SEGMENT = /^\/(?<section>[^/]+)\//u;
export const SOCIAL_IMAGE = {
    path: '/open-graph.png',
    alt: 'The gspot name and logo.',
    width: 1200,
    height: 630,
} as const;

// theme switch
export const THEME_STORAGE_KEY = 'starlight-theme';
export const THEME_SWITCH_LABELS = { dark: 'Switch to light theme', light: 'Switch to dark theme' } as const;
