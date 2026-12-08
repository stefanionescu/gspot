import { FEATURES } from '#docs/config/frame.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { SITE_TITLE, REPOSITORY_URL } from '#docs/config/site.ts';
import { DOCS_ROUTES, CLI_REFERENCE } from '@gspothq/cli/reference';
import type { ToolMark, FeatureCell } from '#docs/types/sections.ts';

// features
const [HOOKS_FEATURE, AGENTS_FEATURE, CHECKS_FEATURE] = FEATURES;

// agents section
export const AGENTS_SECTION = {
    title: ['Agent rules for', 'your stack'],
    lead: 'gspot writes the rule files for your stack to `.gspot/rules/` and lists them in AGENTS.md. AGENTS.md also tells the agent to pass the commit checks before it finishes, and to ask you before it ignores one.',
    rules: { label: AGENTS_FEATURE.name, href: AGENTS_FEATURE.href },
    setupUrl: `${cliPackage.homepage}/setup.md`,
    setupUrlText: `${new URL(cliPackage.homepage).host}/setup.md`,
    setupUrlLabel: 'Copy the setup URL',
} as const;

// checks section
export const CHECKS_SECTION = {
    title: ['A finding stops', 'the commit'],
    lead: 'The pre-commit hook checks your staged files. Each finding names its file, line, and rule, and a `fix:` command when a fixer applies.',
    commits: {
        icon: 'commit',
        title: 'Staged files only',
        text: 'The hook checks only what you staged. Type checks, tests, and the vulnerability scan run at push.',
        link: { label: HOOKS_FEATURE.name, href: HOOKS_FEATURE.href },
    },
    fixes: {
        icon: 'fixed',
        title: 'Every fixer in one run',
        text: '`gspot check --fix <file>` runs every fixer, such as Prettier, ESLint, and Ruff, then checks the file again. A fix that breaks the file is undone.',
        link: { label: CHECKS_FEATURE.name, href: CHECKS_FEATURE.href },
    },
} as const;

// hero
export const HERO = {
    title: ['Lint the code', 'agents write'],
    lead: 'gspot sets up pinned linters, formatters, and type checkers for your languages, runs them before each commit and push, and writes rules for your coding agent.',
    docs: 'Read the docs',
} as const;
// The render is drawn wider than its box, at most at its own width.
export const HERO_ART_WIDTHS = [680, 1376];
export const HOME_PAGE_TITLE = `${SITE_TITLE} · ${HERO.title.join(' ')}`;

// record section
export const RECORD_SECTION = {
    title: ['Every ignore', 'needs a reason'],
    lead: '`gspot ignore` needs a `--reason` and saves it in gspot.toml. An `eslint-disable`, `# noqa`, or `@ts-expect-error` without a reason fails the commit. A raised limit without one fails the push.',
} as const;

// setup section
export const SETUP_SECTION = {
    title: ['Every setting', 'in gspot.toml'],
    lead: '`gspot init` detects your languages and frameworks, writes them to gspot.toml, keeps your Prettier, EditorConfig, or Ruff format settings, and deletes the configs it replaces, such as `.eslintrc.json`.',
    languagesLabel: 'Language',
    copyLabel: 'Copy gspot.toml',
    links: [
        { label: 'Quickstart', href: DOCS_ROUTES.quickstart },
        { label: 'View on GitHub', href: REPOSITORY_URL },
    ],
} as const;

// strict section
export const STRICT_SECTION = {
    title: ['How gspot works'],
    cells: [
        {
            icon: 'pin',
            title: 'Pinned tools',
            text: 'npm, Python, and mise tools install from the lockfiles in `.gspot/`, so every clone runs the same versions.',
        },
        {
            icon: 'layers',
            title: 'Two levels',
            text: `\`basic\` checks bugs, security, style, and formatting. \`all\` adds ${String(CLI_REFERENCE.checks.filter(({ check }) => check.level === 'all').length)}\u{A0}checks, such as naming and file length.`,
        },
        {
            icon: 'scan',
            title: 'Scan first',
            text: '`npx @gspothq/cli scan` runs the basic checks on a copy of your repository and changes nothing.',
        },
        {
            icon: 'workflow',
            title: 'CI',
            text: '`gspot set ci.enabled true` writes a GitHub or GitLab workflow that checks each pull or merge request.',
        },
        {
            icon: 'key',
            title: 'Secrets',
            text: 'Gitleaks scans each change at commit and push.',
        },
        {
            icon: 'package',
            title: 'Dependencies',
            text: 'OSV-Scanner checks each locked package for known advisories at push.',
        },
        { icon: 'type', title: 'Types', text: 'tsc, basedpyright, and the Swift build run before each push.' },
        {
            icon: 'format',
            title: 'Formatting',
            text: 'One `[format]` table sets the indent, line width, and quotes of every formatter.',
        },
        {
            icon: 'help',
            title: 'Explain',
            text: '`gspot explain <check>` prints what the check looks for, why, an example, and the fix.',
        },
    ],
} as const satisfies { title: readonly string[]; cells: readonly FeatureCell[] };

// tools section
export const TOOLS_SECTION = {
    line: 'gspot writes every tool config from one gspot.toml.',
    more: { label: 'Tools by language', href: DOCS_ROUTES.configurations },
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
