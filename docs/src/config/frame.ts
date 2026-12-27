import { CLI_REFERENCE } from '@gspothq/cli/reference';
import { SITE_VERSION } from '#docs/config/changelog.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { NPM_URL, REPOSITORY_URL } from '#docs/config/site.ts';
import type { FeatureLink, FooterColumn } from '#docs/types/frame.ts';

// art
// Each render comes at the size of one screen pixel and at twice that size for sharp screens.
export const ART_DENSITIES = [1, 2];
// A tile render holds its tile in the middle of a black square, so the image is drawn this many times larger than the
// tile it shows.
export const TILE_ART_SCALE = 1.71;

// destinations
export const CHANGELOG_URL = '/changelog/';
export const DOCS_HOME_URL = '/docs/';

// install
export const INSTALL_SECTION = {
    title: 'Set up gspot',
    docs: { label: 'Quickstart', href: CLI_REFERENCE.routes.quickstart },
} as const;
export const INSTALL_LABELS = {
    managerLabel: 'Package manager',
    copyLabel: 'Copy the install command',
} as const;

// features
export const FEATURES = [
    { name: 'Hooks', line: 'Check staged files and pushed commits', href: '/hooks/', icon: 'hook' },
    { name: 'Agent rules', line: 'Give your agent project rules', href: '/agents/', icon: 'bot' },
    {
        name: 'Checks',
        line: 'See what gspot checks and fixes',
        href: '/checks/',
        icon: 'layers',
    },
    { name: 'CI', line: 'Run checks in your pipeline', href: '/ci/', icon: 'workflow' },
] as const satisfies readonly FeatureLink[];

// footer
// A docs link names its page as the page names itself.
export const FOOTER_COLUMNS = [
    {
        title: 'Product',
        links: [
            ...FEATURES.map(({ name, href }) => ({ label: name, href })),
            { label: 'Release notes', href: CHANGELOG_URL },
        ],
    },
    {
        title: 'Docs',
        links: [
            { label: 'Quickstart', href: CLI_REFERENCE.routes.quickstart },
            { label: 'Change settings', href: CLI_REFERENCE.routes.changeSettings },
            { label: 'Checks reference', href: CLI_REFERENCE.routes.checks },
            { label: 'Setup prompt', href: CLI_REFERENCE.routes.setupPrompt },
        ],
    },
    {
        title: 'Project',
        links: [
            { label: 'GitHub', href: REPOSITORY_URL },
            { label: 'Issues', href: cliPackage.bugs.url },
            { label: 'npm', href: NPM_URL },
            { label: 'ESLint plugin', href: CLI_REFERENCE.routes.eslintPlugin },
            { label: 'License', href: `${REPOSITORY_URL}/blob/main/LICENSE.md` },
        ],
    },
] as const satisfies readonly FooterColumn[];
export const FOOTER_LABEL = 'Footer';
export const FOOTER_LEGAL = `${cliPackage.license}. Version ${SITE_VERSION}.`;

// header
// The header navigation and the docs sidebar are both navigation landmarks, so each carries its own name.
export const HEADER_LABELS = {
    changelog: 'Release notes',
    docs: 'Docs',
    features: 'Features',
    featurePages: 'Feature pages',
    github: 'gspot on GitHub',
    home: 'gspot home',
    integrationPages: 'Integration pages',
    integrations: 'Integrations',
    menu: 'Menu',
    navigation: 'Site',
    version: `Release notes of version ${SITE_VERSION}`,
} as const;

// install pill
export const INSTALL_COMMAND_SEPARATOR = ' && ';

// lockup
// The logo of the header and footer, in CSS pixels, drawn for screens of one to three device pixels per CSS pixel.
export const LOCKUP_MARK = { densities: [1, 2, 3], size: 26 } as const;

// menu
export const MENU_LABELS = { github: 'GitHub', navigation: 'Site menu' } as const;
// The docs drawer ends with the feature pages and GitHub.
export const MENU_FOOTER_LINKS = [
    ...FEATURES.map(({ name, href }) => ({ label: name, href })),
    { label: MENU_LABELS.github, href: REPOSITORY_URL },
] as const;

// mock states
export const PILL_LABELS = { blocked: 'Blocked', fixed: 'Fixed', passed: 'Passed' } as const;

// mock text
// A chip may wrap after each slash or dot of a name, such as a path or a Semgrep rule ID.
export const CHIP_BREAK = /(?<=[/.])/u;
// A file view shows this line where it leaves out lines of the file.
export const FILE_GAP = '…';
// A mock breaks prose into lines at spaces, and keeps a code span with the punctuation after it on one line. Markdown
// keeps its headings and comments as they are, and each list item starts a new block that hangs under its marker.
export const MARKDOWN_BLOCK_START = /^\s*(?:#|<!--|[-*]\s|\d+\.\s)/u;
export const MARKDOWN_KEPT_LINE = /^\s*(?:#|<!--)/u;
export const MARKDOWN_LIST_MARKER = /^\s*(?:[-*]|\d+\.)\s+/u;
// A table or a code block cannot rewrap, so an excerpt of Markdown ends before the first one.
export const MARKDOWN_UNWRAPPED = /^\s*(?:\||```)/u;
export const MOCK_WORD = /`[^`]*`\S*|\S+/gu;
// A rule file opens with this phrase, which AGENTS.md leaves out of the sentence that it lists for the file.
export const RULE_OPENING = /^Read this rule /u;
// A gspot.toml array that makes its line longer than this many characters moves its values to a line of their own,
// indented this far, so the file fits a window at every desktop width.
export const TOML_ARRAY_INDENT = '  ';
export const TOML_LINE_WIDTH = 56;

// not found
export const NOT_FOUND = {
    pageTitle: 'Page not found · gspot',
    title: 'Page not found',
    lead: 'Check the address or look up the topic in the docs.',
    docs: 'Open docs',
    home: 'Home',
} as const;

// page
export const SKIP_LINK_LABEL = 'Skip to content';

// setup prompt
export const SETUP_PROMPT = `Fetch and follow the instructions at ${CLI_REFERENCE.urls.setup} to set up gspot in this repository.`;
export const SETUP_PROMPT_LABELS = { idle: 'Setup prompt', copied: 'Prompt copied' } as const;
