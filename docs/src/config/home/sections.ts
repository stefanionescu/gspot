import { FEATURES } from '#docs/config/frame.ts';
import { DOCS_ROUTES } from '@gspothq/cli/reference';
import cliPackage from '#cli-package' with { type: 'json' };
import { SITE_TITLE, REPOSITORY_URL } from '#docs/config/site.ts';
import type { ToolMark, FeatureCell } from '#docs/types/sections.ts';

// features
const [HOOKS_FEATURE, AGENTS_FEATURE, CHECKS_FEATURE] = FEATURES;

// agents section
export const AGENTS_SECTION = {
    title: ['Rules your agent', 'follows'],
    lead: 'gspot writes AGENTS.md and a rule file for each language. Your agent reads them before it writes code.',
    rules: { label: AGENTS_FEATURE.name, href: AGENTS_FEATURE.href },
    setupUrl: `${cliPackage.homepage}/setup.md`,
    setupUrlText: `${new URL(cliPackage.homepage).host}/setup.md`,
    setupUrlLabel: 'Copy the setup URL',
} as const;

// checks section
export const CHECKS_SECTION = {
    title: ['Checks that', 'stay out of your way'],
    lead: 'Hooks check only what you staged. Fixes run in place. Every finding names the file, the line, and the rule.',
    commits: {
        icon: 'commit',
        title: 'Blocks the commit, not the review',
        text: 'The pre-commit hook runs the checks on your staged files and stops a commit that has a finding.',
        link: { label: HOOKS_FEATURE.name, href: HOOKS_FEATURE.href },
    },
    fixes: {
        icon: 'fixed',
        title: 'Fixes what it can',
        text: "`gspot check --fix` applies each tool's own fixes and leaves the rest to you.",
        link: { label: CHECKS_FEATURE.name, href: CHECKS_FEATURE.href },
    },
} as const;

// hero
export const HERO = {
    title: ['Lint the code', 'agents write'],
    lead: 'gspot sets up the linters, formatters, and type checkers your repository needs, runs them before every commit, and writes rules your coding agent follows.',
    docs: 'Read the docs',
} as const;
// The render is drawn wider than its box, at most at its own width.
export const HERO_ART_WIDTHS = [680, 1376];
export const HOME_PAGE_TITLE = `${SITE_TITLE} · ${HERO.title.join(' ')}`;

// record section
export const RECORD_SECTION = {
    title: ['Every exception', 'has a reason'],
    lead: 'An ignore, a raised limit, or a lower level needs a written reason in gspot.toml, so a review sees why.',
} as const;

// setup section
export const SETUP_SECTION = {
    title: ['Set up in one command'],
    lead: '`gspot init` finds your languages and frameworks, turns on the checks for each, and installs the hooks.',
    languagesLabel: 'Language',
    copyLabel: 'Copy gspot.toml',
    links: [
        { label: 'Quickstart', href: DOCS_ROUTES.quickstart },
        { label: 'View on GitHub', href: REPOSITORY_URL },
    ],
} as const;

// strict section
export const STRICT_SECTION = {
    title: ['Strict where it matters'],
    cells: [
        { icon: 'pin', title: 'Pinned tools', text: 'Every tool runs at one version on every machine.' },
        {
            icon: 'layers',
            title: 'Two levels',
            text: 'Basic catches bugs and security problems. All adds size, layout, and naming.',
        },
        { icon: 'scan', title: 'Scan first', text: '`npx @gspothq/cli scan` shows the findings before you install.' },
        { icon: 'workflow', title: 'Same in CI', text: 'One workflow runs the same checks on every push.' },
        { icon: 'key', title: 'Secrets', text: 'Gitleaks reads every staged change and every push.' },
        { icon: 'package', title: 'Dependencies', text: 'OSV-Scanner checks the lockfiles you push.' },
        { icon: 'type', title: 'Types', text: 'The type checker of each language runs at push.' },
        { icon: 'format', title: 'Formatting', text: 'Each language gets its formatter, set from one `format` table.' },
        { icon: 'help', title: 'Explain', text: '`gspot explain <rule>` says what a finding means and how to fix it.' },
    ],
} as const satisfies { title: readonly string[]; cells: readonly FeatureCell[] };

// tools section
export const TOOLS_SECTION = {
    line: 'gspot runs the tools you already know.',
    more: { label: 'Every tool', href: CHECKS_FEATURE.href },
    // Simple Icons holds no logo for SQLFluff, ShellCheck, Hadolint, Gitleaks, Semgrep, or Vale, and SwiftLint shows
    // the Swift logo.
    tools: [
        { name: 'ESLint', logo: 'eslint' },
        { name: 'Prettier', logo: 'prettier' },
        { name: 'TypeScript', logo: 'typescript' },
        { name: 'Ruff', logo: 'ruff' },
        { name: 'Biome', logo: 'biome' },
        { name: 'SQLFluff' },
        { name: 'ShellCheck' },
        { name: 'Hadolint' },
        { name: 'Gitleaks' },
        { name: 'Semgrep' },
        { name: 'SwiftLint', logo: 'swift' },
        { name: 'Vale' },
    ],
} as const satisfies { line: string; more: { label: string; href: string }; tools: readonly ToolMark[] };
