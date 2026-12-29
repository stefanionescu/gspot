import { z } from 'astro/zod';
import { CLI_REFERENCE } from '@gspothq/cli/reference';
import type { Integration } from '#docs/types/frame.ts';
import type { IntegrationLink } from '#docs/types/sections.ts';
import { CONFIGURATION_GROUPS } from '#docs/config/reference.ts';

// integration page schema
// Each page names configurations, checks, and package managers by the names that the CLI ships, so a renamed one fails
// the build.
const checkIdSchema = z.enum(CLI_REFERENCE.checks.map(({ check }) => check.id));
const configurationNameSchema = z.enum(CLI_REFERENCE.configurations.map(({ name }) => name));
const findingSchema = z.object({ file: z.string(), check: checkIdSchema, rule: z.string(), message: z.string() });
const settingValueSchema = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);
const settingsTableSchema = z.record(z.string(), settingValueSchema);
const settingsTablesSchema = z.record(z.string(), settingsTableSchema);
export const integrationPageSchema = z.object({
    title: z.string(),
    lead: z.string(),
    detects: z.string(),
    // The page explains the settings and tools from these configurations.
    featuredConfigurations: z.array(configurationNameSchema).nonempty(),
    // The install pills show this package manager first. A project without a package.json adds gspot through mise.
    packageManager: z.enum(CLI_REFERENCE.setup.map(({ name }) => name)).optional(),
    settings: z.object({
        level: z.literal('all').optional(),
        configurations: z.array(configurationNameSchema).nonempty(),
        tables: settingsTablesSchema.default({}),
    }),
    checks: z.array(checkIdSchema).nonempty(),
    // Pages without a guide link to the configuration reference.
    docs: z.enum(['guide', 'reference']).default('guide'),
    timeline: z.object({ message: z.string(), fix: z.string(), findings: z.array(findingSchema).nonempty() }),
    featuredRules: z.array(z.string()).default([]),
});

// integration sections
// A setting shows the first sentence of its description.
export const FIRST_SENTENCE = /^.*?\.(?=\s|$)/u;
export const INTEGRATION_SECTIONS = {
    hero: {
        guide: '{name} setup guide',
        reference: '{name} configuration reference',
        installMenu: 'hero-install-menu',
    },
    setup: {
        title: 'Setup and checks',
        text: 'gspot looks for {detects}. This example shows the settings and checks for one project.',
        file: 'gspot.toml',
        fileLabel: 'gspot.toml for {name}',
        copyLabel: 'Copy gspot.toml',
        checksLabel: 'The checks that this gspot.toml turns on',
        levelLabel: 'all',
    },
    timeline: {
        text: 'In this example, the `{hook}` hook stops the {stage}. {fix} Then retry the {stage}.',
        label: 'Example of a failed {stage} and a successful retry',
        blockedTime: '09:14:02',
        passedTime: '09:21:37',
        commit: 'c41d2a7',
        fileLabel: 'in',
        ruleLabel: 'rule',
        commitLabel: 'commit',
        stages: {
            commit: { title: 'A failed commit', hook: 'pre-commit' },
            push: { title: 'A failed push', hook: 'pre-push' },
        },
    },
    examples: {
        title: 'Example findings',
        text: 'Run `gspot explain <check>` to see why a check failed and how to fix it.',
        command: 'gspot explain',
        label: 'Examples of findings for {name}',
        more: 'See all {name} checks',
    },
    lint: {
        title: 'ESLint rules',
        text: 'Set options for individual rules in `tools.eslint.rules` in `gspot.toml`.',
        app: 'ESLint',
        label: 'ESLint plugins and rules for {name}',
        groups: { plugins: 'Plugins', added: 'Rules that gspot adds', off: 'Rules turned off' },
        more: {
            plugins: 'See all {name} plugins',
            added: 'See all added {name} rules',
            off: 'See all disabled {name} rules',
        },
    },
    rules: {
        title: 'Agent instructions',
        text: 'Open `.gspot/rules/{file}` to read the instructions for your agent. `AGENTS.md` tells the agent when to use them.',
        copyLabel: 'Copy {file}',
        fileLabel: 'The first lines of {file}',
    },
    settings: {
        title: 'Settings',
        text: 'Run `gspot set <setting> <value>` to change a setting. Explain a weaker value with `--reason`.',
        more: 'See all {name} settings',
    },
    level: {
        title: 'Stricter checks',
        text: 'Run `gspot set level all` to enable these checks.',
        rules: '{count}\u{A0}rules, such as `{rule}`.',
        tools: { eslint: 'ESLint', ruff: 'Ruff' },
        more: 'See all strict {name} checks',
    },
    tools: {
        title: 'Tools and versions',
        text: '`gspot install` installs each tool at the version shown. Unpinned tools come from your project or your machine.',
        unpinned: 'not pinned',
        more: 'See all {name} tools',
    },
    columns: {
        title: 'Next steps',
        quickstart: {
            title: 'Quickstart',
            text: 'Add gspot, run `gspot init`, and commit the setup.',
            link: 'Quickstart',
        },
        docs: {
            text: 'Learn which project files gspot reads and how to change the settings.',
        },
        checks: {
            title: 'Checks reference',
            text: 'Find when each check runs and what it reports.',
            link: 'Checks reference',
        },
    },
} as const;
// A list of the page shows at most this many rows, then counts the rest.
export const LIST_ROWS = 6;
// The sections beside a mock alternate between the two sides of the page.
export const SPLIT_SIDES = 2;

// integrations
// The Integrations menu groups the links in rows of three.
export const INTEGRATIONS = [
    { slug: 'typescript', name: 'TypeScript', logo: 'typescript' },
    { slug: 'javascript', name: 'JavaScript', logo: 'javascript' },
    { slug: 'python', name: 'Python', logo: 'python' },
    { slug: 'swift', name: 'Swift', logo: 'swift' },
    { slug: 'postgres', name: 'PostgreSQL', logo: 'postgresql' },
    { slug: 'supabase', name: 'Supabase', logo: 'supabase' },
    { slug: 'nextjs', name: 'Next.js', logo: 'nextdotjs' },
    { slug: 'react', name: 'React', logo: 'react' },
    { slug: 'astro', name: 'Astro', logo: 'astro' },
    { slug: 'svelte', name: 'Svelte', logo: 'svelte' },
    { slug: 'vue', name: 'Vue', logo: 'vuedotjs' },
    { slug: 'django', name: 'Django', logo: 'django' },
    { slug: 'fastapi', name: 'FastAPI', logo: 'fastapi' },
    { slug: 'docker', name: 'Docker', logo: 'docker' },
    { slug: 'github-actions', name: 'GitHub Actions', logo: 'githubactions' },
] as const satisfies readonly Integration[];
const INTEGRATION_LINKS = new Map<string, IntegrationLink>([
    ...INTEGRATIONS.map(({ slug, name, logo }) => [slug, { label: name, logo, href: `/${slug}/` }] as const),
    [
        'cloudflare',
        { label: 'Cloudflare', logo: 'cloudflare', href: `${CLI_REFERENCE.routes.configurations}cloudflare/` },
    ],
]);
export const INTEGRATION_GROUPS = CONFIGURATION_GROUPS.map(({ group, title, configurations }) => ({
    title: group === 'framework' ? 'Frameworks and libraries' : title,
    links: configurations.flatMap(({ name }) => INTEGRATION_LINKS.get(name) ?? []),
})).filter(({ links }) => links.length > 0);
// No integrations page exists, so the Integrations panel points to the list of the docs introduction.
export const INTEGRATIONS_INDEX = { label: 'All integrations', href: '/docs/#integrations' } as const;

// rule excerpt
// A rule file excerpt shows at most this many of its first lines, rewrapped to this many characters so a window shows
// each line whole.
export const RULE_EXCERPT = { lines: 18, width: 56 } as const;
export const RULE_FILE_FOLDER = '.gspot/rules/';
