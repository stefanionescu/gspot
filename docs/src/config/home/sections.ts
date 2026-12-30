import { FEATURES } from '#docs/config/frame.ts';
import { SCAN_COMMAND } from '#docs/config/site.ts';
import { CLI_REFERENCE } from '@gspothq/cli/reference';
import { INTEGRATION_LINKS } from '#docs/config/integrations.ts';
import type { FeatureCell, IntegrationLink } from '#docs/types/sections.ts';

// features
const [HOOKS_FEATURE, AGENTS_FEATURE, CHECKS_FEATURE] = FEATURES;

// agents section
export const AGENTS_SECTION = {
    title: 'Rules for coding agents',
    lead: '`AGENTS.md` tells your agent which rules apply to each task. Add your own instructions outside the block gspot manages.',
    rules: { label: AGENTS_FEATURE.name, href: AGENTS_FEATURE.href },
} as const;

// checks section
export const CHECKS_SECTION = {
    title: 'Checks before a commit',
    lead: 'When a check fails, the commit stops. The report shows what failed and where to look.',
    commits: {
        icon: 'commit',
        title: 'Stage part of a file',
        text: 'The hook checks the version you staged. You can keep working on the rest of the file.',
        link: { label: HOOKS_FEATURE.name, href: HOOKS_FEATURE.href },
    },
    fixes: {
        icon: 'fixed',
        title: 'Apply fixes',
        text: 'Run `gspot check --fix <file>` to apply automatic fixes. Review the diff before staging the changes.',
        link: { label: CHECKS_FEATURE.name, href: CHECKS_FEATURE.href },
    },
} as const;

// hero
export const HERO = {
    title: 'Catch errors before you commit',
    lead: 'gspot sets up linters, formatters, Git hooks, and rules for coding agents in your project.',
    quickstart: { label: 'Quickstart', href: CLI_REFERENCE.routes.quickstart },
} as const;
// The render is drawn wider than its box, at most at its own width.
export const HERO_ART_WIDTHS = [680, 1376];

// record section
export const RECORD_SECTION = {
    title: 'Exceptions by file or rule',
    lead: 'Use `gspot ignore` to limit an exception to a rule or path. Include `--reason` so reviewers know why.',
} as const;

// setup section
export const SETUP_SECTION = {
    title: 'Project settings',
    lead: '`gspot.toml` stores your project settings. Each example shows which checks run and how to configure them.',
    groupsLabel: 'Configuration examples',
    copyLabel: 'Copy gspot.toml',
    links: [
        { label: 'Change settings', href: CLI_REFERENCE.routes.changeSettings },
        { label: 'Settings reference', href: CLI_REFERENCE.routes.settings },
    ],
} as const;

// overview
export const OVERVIEW = {
    title: 'How gspot works',
    cells: [
        {
            icon: 'pin',
            title: 'Tool versions',
            text: 'Commit the lockfiles in `.gspot/` so everyone installs the same tool versions.',
            href: CLI_REFERENCE.routes.install,
        },
        {
            icon: 'layers',
            title: 'Check levels',
            text: 'Start with `basic`. Switch to `all` for stricter rules on naming, file length, and code structure.',
            href: CLI_REFERENCE.routes.levels,
        },
        {
            icon: 'scan',
            title: 'Preview changes',
            text: `Run \`${SCAN_COMMAND}\` to check a copy and see which files setup will replace.`,
            href: CLI_REFERENCE.routes.quickstart,
        },
        {
            icon: 'workflow',
            title: 'Continuous integration',
            text: 'Use your existing pipeline or generate a workflow for GitHub Actions or GitLab CI.',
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
            title: 'Type checks',
            text: 'Before a push, gspot runs tools such as TypeScript for `.ts` files and basedpyright for Python.',
            href: CLI_REFERENCE.routes.configurations,
        },
        {
            icon: 'format',
            title: 'Formatting',
            text: 'Set indentation, quotes, and line width in `[format]`. Override them for specific files.',
            href: CLI_REFERENCE.routes.changeSettings,
        },
        {
            icon: 'help',
            title: 'Check details',
            text: 'Run `gspot explain <check>` for an example, the reason for the check, and a suggested fix.',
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
    groups: [...INTEGRATION_LINKS, { title: 'Tools', links: TOOL_LINKS }],
} as const;
