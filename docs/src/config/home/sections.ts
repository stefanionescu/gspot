import { FEATURES } from '#docs/config/frame.ts';
import { CLI_REFERENCE } from '@gspothq/cli/reference';
import { INTEGRATION_GROUPS } from '#docs/config/integrations.ts';
import { SITE_TITLE, REPOSITORY_URL } from '#docs/config/site.ts';
import type { FeatureCell, IntegrationLink } from '#docs/types/sections.ts';

// features
const [HOOKS_FEATURE, AGENTS_FEATURE, CHECKS_FEATURE] = FEATURES;

// agents section
export const AGENTS_SECTION = {
    title: 'Rules for your coding agent',
    lead: 'gspot lists the rules for your project in `AGENTS.md`. Each entry tells the agent when to read the rule file.',
    rules: { label: AGENTS_FEATURE.name, href: AGENTS_FEATURE.href },
} as const;

// checks section
export const CHECKS_SECTION = {
    title: 'Check staged changes',
    lead: 'The commit hook checks the files you stage. If it finds a problem, the report tells you where to look and how to fix it.',
    commits: {
        icon: 'commit',
        title: 'Work in progress',
        text: 'Stage part of a file and the hook checks that version. Your other edits stay in your working tree.',
        link: { label: HOOKS_FEATURE.name, href: HOOKS_FEATURE.href },
    },
    fixes: {
        icon: 'fixed',
        title: 'Apply fixes',
        text: 'Run `gspot check --fix <file>` to apply available fixes and check the result. Review the diff before you stage it.',
        link: { label: CHECKS_FEATURE.name, href: CHECKS_FEATURE.href },
    },
} as const;

// hero
export const HERO = {
    title: 'Check code before you commit',
    lead: 'gspot sets up linters, formatters, and Git hooks for your project. It also writes instructions for your coding agent.',
    quickstart: { label: 'Quickstart', href: CLI_REFERENCE.routes.quickstart },
} as const;
// The render is drawn wider than its box, at most at its own width.
export const HERO_ART_WIDTHS = [680, 1376];
export const HOME_PAGE_TITLE = `${SITE_TITLE} · ${HERO.title}`;

// record section
export const RECORD_SECTION = {
    title: 'Explain an exception',
    lead: 'Use `gspot ignore` with `--reason` to record why a finding can stay. Limit the exception to the file or rule that needs it.',
} as const;

// setup section
export const SETUP_SECTION = {
    title: 'Configure gspot in gspot.toml',
    lead: 'Commit your tool configs before setup. `gspot init` detects languages, frameworks, and platforms, imports supported settings, and removes the configs it replaces.',
    groupsLabel: 'Configuration examples',
    copyLabel: 'Copy gspot.toml',
    links: [
        { label: 'Quickstart', href: CLI_REFERENCE.routes.quickstart },
        { label: 'View on GitHub', href: REPOSITORY_URL },
    ],
} as const;

// overview
export const OVERVIEW = {
    title: 'How gspot works',
    cells: [
        {
            icon: 'pin',
            title: 'Tool versions',
            text: 'Commit the lockfiles in `.gspot/` so other clones install the same tool versions.',
            href: CLI_REFERENCE.routes.install,
        },
        {
            icon: 'layers',
            title: 'Check levels',
            text: 'Start with `basic`. Choose `all` to add checks such as naming and file length.',
            href: CLI_REFERENCE.routes.levels,
        },
        {
            icon: 'scan',
            title: 'Try gspot',
            text: 'Run `npx @gspothq/cli scan` to check a temporary copy. Review the report before setup.',
            href: CLI_REFERENCE.routes.quickstart,
        },
        {
            icon: 'workflow',
            title: 'Continuous integration',
            text: 'Run gspot in your pipeline or generate a GitHub or GitLab workflow.',
            href: CLI_REFERENCE.routes.ci,
        },
        {
            icon: 'key',
            title: 'Secrets',
            text: 'Gitleaks scans changes for secrets before you commit and push.',
            href: '/docs/security/#when-gspot-finds-a-secret',
        },
        {
            icon: 'package',
            title: 'Dependencies',
            text: 'OSV-Scanner checks locked dependencies for known vulnerabilities.',
            href: '/docs/dependencies/',
        },
        {
            icon: 'type',
            title: 'Types',
            text: 'Type checks run before you push. The tools depend on your project.',
            href: CLI_REFERENCE.routes.configurations,
        },
        {
            icon: 'format',
            title: 'Formatting',
            text: 'Set indentation, quotes, and line width in `[format]`. Use an override for files that need different settings.',
            href: CLI_REFERENCE.routes.changeSettings,
        },
        {
            icon: 'help',
            title: 'Understand a finding',
            text: 'Run `gspot explain <check>` to see an example and the suggested fix.',
            href: '/docs/run-checks/#explain-a-finding',
        },
    ],
} as const satisfies { title: string; cells: readonly FeatureCell[] };

// integrations
const CONFIGURATIONS = CLI_REFERENCE.routes.configurations;
const TOOL_LINKS: readonly IntegrationLink[] = [
    { label: 'ESLint', logo: 'eslint', href: `${CONFIGURATIONS}javascript/#eslint` },
    { label: 'Prettier', logo: 'prettier', href: `${CONFIGURATIONS}format/#prettier` },
    { label: 'Ruff', logo: 'ruff', href: `${CONFIGURATIONS}python/#ruff` },
    { label: 'Biome', logo: 'biome', href: `${CONFIGURATIONS}javascript/#biome` },
    { label: 'SQLFluff', href: `${CONFIGURATIONS}sql/#sqlfluff` },
    { label: 'ShellCheck', href: `${CONFIGURATIONS}bash/#shellcheck` },
    { label: 'Hadolint', href: `${CONFIGURATIONS}docker/#hadolint` },
    { label: 'Gitleaks', href: `${CONFIGURATIONS}secrets/#gitleaks-staged` },
    { label: 'Semgrep', href: `${CONFIGURATIONS}security/#semgrep` },
    { label: 'SwiftLint', logo: 'swift', href: `${CONFIGURATIONS}swift/#swiftlint` },
    { label: 'Vale', href: `${CONFIGURATIONS}prose/#vale` },
];
export const INTEGRATIONS_SECTION = {
    title: 'Integrations and tools',
    groups: [...INTEGRATION_GROUPS, { title: 'Tools', links: TOOL_LINKS }],
    more: { label: 'All configurations', href: CONFIGURATIONS },
} as const;
