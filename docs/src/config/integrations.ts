import { z } from 'astro/zod';
import { CLI_REFERENCE } from '@gspothq/cli/reference';
import type { Integration } from '#docs/types/frame.ts';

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
    runs: z.string(),
    reads: z.string(),
    // The configurations that the stack itself brings, which the sections after the gspot.toml describe.
    stack: z.array(configurationNameSchema).nonempty(),
    // The install pills show this package manager first. A project without a package.json adds gspot through mise.
    packageManager: z.enum(CLI_REFERENCE.setup.map(({ name }) => name)).optional(),
    settings: z.object({
        configurations: z.array(configurationNameSchema).nonempty(),
        tables: settingsTablesSchema.default({}),
    }),
    checks: z.array(checkIdSchema).nonempty(),
    // A stack without a guide of its own links its configuration reference page.
    docs: z.enum(['guide', 'reference']).default('guide'),
    timeline: z.object({ message: z.string(), findings: z.array(findingSchema).nonempty() }),
    // The messages of the ESLint rules of the stack that the page lists first.
    featuredRules: z.array(z.string()).default([]),
});

// integration sections
// A setting shows the first sentence of its description.
export const FIRST_SENTENCE = /^.*?\.(?=\s|$)/u;
// `{name}` stands for the name of the stack, and the other placeholders for a value of its page.
export const INTEGRATION_SECTIONS = {
    hero: { title: ['Lint {name}', 'with gspot'], docs: '{name} docs', installMenu: 'hero-install-menu' },
    runs: {
        title: ['What gspot runs', 'for {name}'],
        text: '`gspot init` reads {reads}, writes this gspot.toml, and turns on these checks.',
        file: 'gspot.toml',
        fileLabel: 'gspot.toml for {name}',
        copyLabel: 'Copy gspot.toml',
        checksLabel: 'The checks that this gspot.toml turns on',
        levelLabel: 'all',
    },
    timeline: {
        text: 'The {hook} hook stops the {stage} until each finding is fixed or ignored with a reason.',
        label: 'A {stage} that the {hook} hook stopped, then let through',
        blockedTime: '09:14:02',
        passedTime: '09:21:37',
        commit: 'c41d2a7',
        fileLabel: 'in',
        ruleLabel: 'rule',
        commitLabel: 'commit',
        stages: {
            commit: { title: ['Stopped at', 'the commit'], hook: 'pre-commit' },
            push: { title: ['Stopped at', 'the push'], hook: 'pre-push' },
        },
    },
    examples: {
        title: ['What the', 'checks catch'],
        text: 'Each example comes from `gspot explain <check>`.',
        command: 'gspot explain',
        label: 'What the checks of {name} report',
        more: '{count} more checks',
    },
    lint: {
        title: ['Lint rules', 'for {name}'],
        // The sentence names the parts that the window shows.
        text: {
            pluginsAndRules:
                'gspot turns on these ESLint plugins at the versions it pins, and adds or turns off the rules below.',
            plugins: 'gspot turns on these ESLint plugins at the versions it pins.',
            rules: 'gspot adds or turns off these ESLint rules for {name}.',
        },
        app: 'ESLint',
        label: 'The ESLint plugins and rules of {name}',
        groups: { plugins: 'Plugins', added: 'Rules that gspot adds', off: 'Rules turned off' },
        more: { plugins: '{count} more plugins', added: '{count} more rules' },
    },
    rules: {
        title: ['Rules for', 'your agent'],
        text: 'gspot writes `{file}` into `.gspot/rules/` and lists it in AGENTS.md. It has these sections: {headings}.',
        copyLabel: 'Copy {file}',
        fileLabel: 'The first lines of {file}',
    },
    settings: {
        title: 'Settings for {name}',
        text: '`gspot set <setting> <value>` changes one. A weaker value needs `--reason`.',
        more: '{count} more settings',
    },
    level: {
        title: 'What level all adds',
        text: '`gspot set level all` turns these on.',
        rules: '{count}\u{A0}rules, such as `{rule}`.',
        tools: { eslint: 'ESLint', ruff: 'Ruff' },
        more: '{count} more checks',
    },
    tools: {
        title: 'Tools and versions',
        text: '`gspot install` installs each tool at the version shown. A tool that is not pinned comes from your project or your machine.',
        unpinned: 'not pinned',
        more: '{count} more tools',
    },
    columns: {
        title: 'In the docs',
        quickstart: {
            title: 'Quickstart',
            text: 'Add gspot, run `gspot init`, and commit the setup.',
            link: 'Read the quickstart',
        },
        docs: {
            title: '{name} in the docs',
            text: 'What each {name} check reads, and the settings that change it.',
            link: '{name} docs',
        },
        checks: {
            title: 'Checks reference',
            text: 'Every check, the stage it runs at, and its level.',
            link: 'Read the checks reference',
        },
    },
    pageTitle: '{name} · gspot',
    description: 'Lint {name} with gspot. {runs}',
} as const;
// A list of the page shows at most this many rows, then counts the rest.
export const LIST_ROWS = 6;
// The sections beside a mock alternate between the two sides of the page.
export const SPLIT_SIDES = 2;

// integrations
// The Integrations panel lists the stacks in this order, three to a row.
export const INTEGRATIONS = [
    { slug: 'typescript', name: 'TypeScript', logo: 'typescript' },
    { slug: 'javascript', name: 'JavaScript', logo: 'javascript' },
    { slug: 'python', name: 'Python', logo: 'python' },
    { slug: 'swift', name: 'Swift', logo: 'swift' },
    { slug: 'postgres', name: 'Postgres', logo: 'postgresql' },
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
// No integrations page exists, so the Integrations panel points to the list of the docs introduction.
export const INTEGRATIONS_INDEX = { label: 'All integrations', href: '/docs/#integrations' } as const;

// rule excerpt
// A rule file excerpt shows at most this many of its first lines, rewrapped to this many characters so a window shows
// each line whole.
export const RULE_EXCERPT = { lines: 18, width: 56 } as const;
export const RULE_FILE_FOLDER = '.gspot/rules/';
// The page names the sections of a rule file from the headings that start with this marker.
export const RULE_FILE_SECTION = '## ';
