import cliPackage from '#cli-package' with { type: 'json' };
import { NPM_URL, REPOSITORY_URL } from '#docs/config/site.ts';
import type { FeatureLink, FooterColumn } from '#docs/types/frame.ts';
import { DOCS_PATHS, DOCS_ROUTES, CLI_REFERENCE } from '@gspothq/cli/reference';

// art
// Each render comes at the size of one screen pixel and at twice that size for sharp screens.
export const ART_DENSITIES = [1, 2];
// A tile render holds its tile in the middle of a black square, so the image is drawn this many times larger than the
// tile it shows.
export const TILE_ART_SCALE = 1.71;

// destinations
export const CHANGELOG_URL = '/changelog/';
export const DOCS_HOME_URL = '/docs/';

// closing
export const CLOSING = {
    title: 'Lint your next commit',
    docs: { label: 'Read the docs', href: DOCS_HOME_URL },
    managerLabel: 'Package manager',
    copyLabel: 'Copy the install command',
} as const;

// features
export const FEATURES = [
    { name: 'Hooks', line: 'Checks before every commit and push.', href: '/hooks/', icon: 'hook' },
    { name: 'Agent rules', line: 'AGENTS.md and a rule file for each language.', href: '/agents/', icon: 'bot' },
    {
        name: 'Checks',
        line: `${String(CLI_REFERENCE.checks.length)}\u{A0}checks at two levels.`,
        href: '/checks/',
        icon: 'layers',
    },
    { name: 'CI', line: 'The same checks in your pipeline.', href: '/ci/', icon: 'workflow' },
] as const satisfies readonly FeatureLink[];

// footer
// A docs link names its page as the page names itself.
export const FOOTER_COLUMNS = [
    {
        title: 'Product',
        links: [
            ...FEATURES.map(({ name, href }) => ({ label: name, href })),
            { label: 'Changelog', href: CHANGELOG_URL },
        ],
    },
    {
        title: 'Docs',
        links: [
            { label: 'Quickstart', href: DOCS_ROUTES.quickstart },
            { label: 'Change settings', href: DOCS_ROUTES.changeSettings },
            { label: 'Checks reference', href: DOCS_ROUTES.checks },
            { label: 'Setup prompt', href: DOCS_ROUTES.setupPrompt },
        ],
    },
    {
        title: 'Project',
        links: [
            { label: 'GitHub', href: REPOSITORY_URL },
            { label: 'Issues', href: cliPackage.bugs.url },
            { label: 'npm', href: NPM_URL },
            { label: 'ESLint plugin', href: DOCS_ROUTES.eslintPlugin },
            { label: 'License', href: `${REPOSITORY_URL}/blob/main/LICENSE.md` },
        ],
    },
] as const satisfies readonly FooterColumn[];
export const FOOTER_LABEL = 'Footer';
export const FOOTER_LEGAL = `${cliPackage.license}. Version ${cliPackage.version}.`;

// header
// The header navigation and the docs sidebar are both navigation landmarks, so each carries its own name.
export const HEADER_LABELS = {
    changelog: 'Changelog',
    docs: 'Docs',
    features: 'Features',
    featurePages: 'Feature pages',
    github: 'gspot on GitHub',
    home: 'gspot home',
    integrationPages: 'Integration pages',
    integrations: 'Integrations',
    menu: 'Menu',
    navigation: 'Site',
    version: `Release notes of version ${cliPackage.version}`,
} as const;

// mark
// The full-color gspot mark: two blue arcs around an orange sphere.
export const MARK = {
    viewBox: '56 56 400 400',
    upperArc:
        'M370.51 109.43A186 186 0 0 0 71.81 230.11A52 52 0 0 0 174.8 244.59A82 82 0 0 1 306.48 191.38A52 52 0 0 0 370.51 109.43Z',
    lowerArc:
        'M141.49 402.57A186 186 0 0 0 440.19 281.89A52 52 0 0 0 337.2 267.41A82 82 0 0 1 205.52 320.62A52 52 0 0 0 141.49 402.57Z',
    sphere: 'M198 256a58 58 0 1 0 116 0a58 58 0 1 0 -116 0Z',
    arcColor: '#2457ff',
    sphereColor: '#ff7a1a',
} as const;

// menu
export const MENU_LABELS = { github: 'GitHub', navigation: 'Site' } as const;

// mock states
export const PILL_LABELS = { blocked: 'Blocked', fixed: 'Fixed', passed: 'Passed' } as const;

// mock text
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
    lead: 'The page moved or never existed.',
    docs: 'Read the docs',
    home: 'Home',
} as const;

// orbit
// Each arc of the hero orbit is a stack of this many flat layers, from its far wall to its face.
export const ORBIT_LAYERS = 20;

// page
export const SKIP_LINK_LABEL = 'Skip to content';

// setup prompt
export const SETUP_PROMPT = `Fetch and follow the instructions at ${DOCS_PATHS.setup} to set up gspot in this repository.`;
export const SETUP_PROMPT_LABELS = { idle: 'Setup prompt', copied: 'Prompt copied' } as const;
