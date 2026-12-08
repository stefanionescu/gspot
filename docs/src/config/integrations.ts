import { z } from 'astro/zod';
import { CLI_REFERENCE } from '@gspothq/cli/reference';
import type { Integration } from '#docs/types/frame.ts';

// integration page schema
// Each page names configurations and checks by the names that the CLI ships, so a renamed one fails the build.
const checkIdSchema = z.enum(CLI_REFERENCE.checks.map(({ check }) => check.id));
const configurationNameSchema = z.enum(CLI_REFERENCE.configurations.map(({ name }) => name));
const findingSchema = z.object({ file: z.string(), check: checkIdSchema, rule: z.string(), message: z.string() });
const settingValueSchema = z.union([z.string(), z.number(), z.boolean(), z.array(z.string())]);
const settingsTableSchema = z.record(z.string(), settingValueSchema);
const settingsTablesSchema = z.record(z.string(), settingsTableSchema);
export const integrationPageSchema = z.object({
    runs: z.string(),
    reads: z.string(),
    settings: z.object({
        configurations: z.array(configurationNameSchema).nonempty(),
        tables: settingsTablesSchema.default({}),
    }),
    checks: z.array(checkIdSchema).nonempty(),
    // A stack without a guide of its own links its configuration reference page.
    docs: z.enum(['guide', 'reference']).default('guide'),
    longForm: z
        .object({
            message: z.string(),
            findings: z.array(findingSchema).nonempty(),
            ruleFile: z.string(),
            changes: z.string(),
        })
        .optional(),
});

// integration sections
// `{name}` stands for the name of the stack, and the other placeholders for a field of its page.
export const INTEGRATION_SECTIONS = {
    hero: { title: ['Lint {name}', 'with gspot'], docs: '{name} docs' },
    runs: {
        title: ['What gspot runs', 'for {name}'],
        text: 'gspot init reads {reads}, writes this gspot.toml, and turns on these checks.',
        file: 'gspot.toml',
        fileLabel: 'gspot.toml for {name}',
        copyLabel: 'Copy gspot.toml',
        checksLabel: 'The checks that this gspot.toml turns on',
    },
    caught: {
        title: ['Caught before', 'the commit'],
        text: 'The pre-commit hook stops the commit and names the file, the line, and the rule of each finding.',
        label: 'Commits that the pre-commit hook stopped, then let through',
        blockedTime: '09:14:02',
        passedTime: '09:21:37',
        commit: 'c41d2a7',
        fileLabel: 'in',
        ruleLabel: 'rule',
        commitLabel: 'commit',
    },
    rules: {
        title: ['Rules your', 'agent gets'],
        text: 'gspot writes {file} into .gspot/rules/ and lists it in AGENTS.md, so your agent reads it before it changes {changes}.',
        copyLabel: 'Copy {file}',
        fileLabel: 'The first lines of {file}',
    },
    columns: {
        title: 'All you need',
        quickstart: {
            title: 'Quickstart',
            text: 'Add gspot, run gspot init, and commit the setup.',
            link: 'Read the guide',
        },
        docs: {
            title: '{name} in the docs',
            text: 'What each {name} check reads, and the settings that change it.',
            link: 'Read the docs',
        },
        checks: {
            title: 'Checks reference',
            text: 'Every check, the stage it runs at, and its level.',
            link: 'See the checks',
        },
    },
    pageTitle: '{name} · gspot',
    description: 'Lint {name} with gspot. {runs}',
} as const;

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
// A rule file excerpt shows its first lines, rewrapped to this many characters so a window shows each line whole.
export const RULE_EXCERPT = { lines: 18, width: 56 } as const;
// A table or a code block cannot rewrap, so the excerpt ends before the first one.
export const RULE_EXCERPT_STOP = /^\s*(?:\||```)/u;
export const RULE_FILE_FOLDER = '.gspot/rules/';
