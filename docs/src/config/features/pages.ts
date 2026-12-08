import { FEATURES } from '#docs/config/frame.ts';
import { SITE_TITLE } from '#docs/config/site.ts';
import { DOCS_ROUTES, CLI_REFERENCE } from '@gspothq/cli/reference';
import type { GuideColumn, FeaturePage } from '#docs/types/sections.ts';

// features
const [HOOKS_FEATURE, AGENTS_FEATURE, CHECKS_FEATURE, CI_FEATURE] = FEATURES;

// docs pages
// The site links these docs pages, which DOCS_ROUTES does not name.
export const DOCS_PAGES = {
    codingAgents: '/docs/coding-agents/',
    fixFindings: '/docs/run-checks/#fix-findings-automatically',
    hooks: '/docs/hooks/',
    ignore: '/docs/ignore/',
    runChecks: '/docs/run-checks/',
} as const;

// guide columns
export const CHECKS_COLUMN = {
    mark: { icon: 'list' },
    title: 'Checks reference',
    text: 'Every check, the stage it runs at, and its level.',
    link: { label: 'See the checks', href: DOCS_ROUTES.checks },
} as const satisfies GuideColumn;
export const GUIDE_LINK_LABELS = { docs: 'Read the docs', guide: 'Read the guide' } as const;
export const GUIDES_TITLE = 'All you need';

// feature pages
export const FEATURE_PAGES = {
    hooks: {
        title: `${HOOKS_FEATURE.name} · ${SITE_TITLE}`,
        art: 'feature-hooks.jpg',
        heading: ['Checks before', 'every commit'],
        lead: 'gspot installs three Git hooks that run the checks before each commit and push, and stop on a finding.',
        docs: { label: 'Hooks docs', href: DOCS_PAGES.hooks },
        sections: [
            {
                title: ['Only what', 'you staged'],
                text: 'The pre-commit hook runs the commit checks on the files as you staged them. A change that you did not stage waits for its own commit.',
                link: { label: 'Run checks', href: DOCS_PAGES.runChecks },
            },
            {
                title: ['Push runs', 'the rest'],
                text: 'Type checks, tests, and the vulnerability scan read the whole project, so the pre-push hook runs them on the files that the push changes.',
                link: { label: 'Stages', href: DOCS_ROUTES.stage },
            },
            {
                title: ['A message', 'that says why'],
                text: 'The commit-msg hook checks each new message, and stops a session link, a plan step, or a footer with no issue number.',
                link: { label: 'Commit checks', href: DOCS_ROUTES.checks },
            },
        ],
        columns: [
            {
                mark: { icon: 'zap' },
                title: 'Quickstart',
                text: 'Add gspot, run gspot init, and commit the setup.',
                link: { label: GUIDE_LINK_LABELS.guide, href: DOCS_ROUTES.quickstart },
            },
            {
                mark: { icon: 'hook' },
                title: HOOKS_FEATURE.name,
                text: 'What each hook runs, and how to run the same checks by hand.',
                link: { label: GUIDE_LINK_LABELS.docs, href: DOCS_PAGES.hooks },
            },
            CHECKS_COLUMN,
        ],
    },
    agents: {
        title: `${AGENTS_FEATURE.name} · ${SITE_TITLE}`,
        art: 'feature-agents.jpg',
        heading: ['Rules for', 'coding agents'],
        lead: 'gspot writes AGENTS.md and a rule file for each language, so a coding agent writes code that passes the checks.',
        docs: { label: 'Agent rules docs', href: DOCS_PAGES.codingAgents },
        sections: [
            {
                title: ['One setup', 'prompt'],
                text: 'Paste the prompt into Claude Code, Codex, or Cursor. The agent runs gspot scan, asks which level to use, and waits for your answer.',
                link: { label: 'Quickstart', href: DOCS_ROUTES.quickstart },
            },
            {
                title: ['A rule for', 'each language'],
                text: 'gspot writes the rule files that your languages, frameworks, and level need into .gspot/rules/, and lists them in AGENTS.md.',
                link: { label: 'Rule files', href: DOCS_PAGES.codingAgents },
            },
            {
                title: ['The same checks,', 'before and after'],
                text: 'The agent runs gspot check on its staged change before it finishes, and the hook runs the same checks at the commit.',
                link: { label: HOOKS_FEATURE.name, href: HOOKS_FEATURE.href },
            },
        ],
        columns: [
            {
                mark: { icon: 'zap' },
                title: 'Quickstart',
                text: 'Set gspot up by hand or with the setup prompt.',
                link: { label: GUIDE_LINK_LABELS.guide, href: DOCS_ROUTES.quickstart },
            },
            {
                mark: { icon: 'bot' },
                title: 'Coding agents',
                text: 'Which agents read AGENTS.md, and what the block tells them.',
                link: { label: GUIDE_LINK_LABELS.docs, href: DOCS_PAGES.codingAgents },
            },
            CHECKS_COLUMN,
        ],
    },
    checks: {
        title: `${CHECKS_FEATURE.name} · ${SITE_TITLE}`,
        art: 'feature-checks.jpg',
        heading: [`${String(CLI_REFERENCE.checks.length)} checks,`, 'two levels'],
        lead: "Each check runs one tool or a check of gspot's own, and fails when it finds a problem.",
        docs: { label: 'Checks reference', href: DOCS_ROUTES.checks },
        sections: [
            {
                title: ['Basic', 'or all'],
                text: `Basic checks for bugs, security problems, code style, and formatting. All adds stricter rules and ${String(CLI_REFERENCE.allLevelTools.length)} more tools.`,
                link: { label: 'Levels', href: DOCS_ROUTES.levels },
            },
            {
                title: ['Fixes', 'in place'],
                text: 'gspot check --fix runs the formatters and the lint fixers on the files that you name, then checks them again.',
                link: { label: 'Fix findings', href: DOCS_PAGES.fixFindings },
            },
            {
                title: ['Explain', 'any rule'],
                text: 'gspot explain takes a check, a lint rule, or a setting, and says what it looks for, why, and how to fix it.',
                link: { label: 'Commands', href: DOCS_ROUTES.commands },
            },
        ],
        columns: [
            {
                mark: { icon: 'zap' },
                title: 'Quickstart',
                text: 'Try the checks on a copy with gspot scan.',
                link: { label: GUIDE_LINK_LABELS.guide, href: DOCS_ROUTES.quickstart },
            },
            {
                mark: { icon: 'shield' },
                title: 'Ignore a finding',
                text: 'Let one finding pass, with a reason in gspot.toml.',
                link: { label: GUIDE_LINK_LABELS.docs, href: DOCS_PAGES.ignore },
            },
            CHECKS_COLUMN,
        ],
    },
    ci: {
        title: `${CI_FEATURE.name} · ${SITE_TITLE}`,
        art: 'feature-ci.jpg',
        heading: ['The same checks', 'in CI'],
        lead: 'Run gspot in your own pipeline, or let it write a GitHub or GitLab workflow.',
        docs: { label: 'CI docs', href: DOCS_ROUTES.ci },
        sections: [
            {
                title: ['One workflow', 'file'],
                text: 'Run gspot set ci.enabled true, and gspot writes the workflow with each action and tool pinned.',
                link: { label: 'CI docs', href: DOCS_ROUTES.ci },
            },
            {
                title: ['Only what', 'changed'],
                text: 'The workflow passes the base revision, so the lint checks read the commits and files that changed.',
                link: { label: 'Run checks', href: DOCS_PAGES.runChecks },
            },
            {
                title: ['Fails with', 'the line'],
                text: 'On GitHub, each finding becomes an annotation on its file and line.',
                link: { label: 'CI docs', href: DOCS_ROUTES.ci },
            },
        ],
        columns: [
            {
                mark: { icon: 'zap' },
                title: 'Quickstart',
                text: 'Clear the first findings before you turn on CI.',
                link: { label: GUIDE_LINK_LABELS.guide, href: DOCS_ROUTES.quickstart },
            },
            {
                mark: { icon: 'workflow' },
                title: CI_FEATURE.name,
                text: 'The workflow gspot writes, and the steps for your own pipeline.',
                link: { label: GUIDE_LINK_LABELS.docs, href: DOCS_ROUTES.ci },
            },
            CHECKS_COLUMN,
        ],
    },
} as const satisfies Record<string, FeaturePage>;
