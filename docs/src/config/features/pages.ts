import { FEATURES } from '#docs/config/frame.ts';
import { SITE_TITLE } from '#docs/config/site.ts';
import { DOCS_ROUTES, CLI_REFERENCE } from '@gspothq/cli/reference';
import type { GuideColumn, FeaturePage } from '#docs/types/sections.ts';

// features
const [HOOKS_FEATURE, AGENTS_FEATURE, CHECKS_FEATURE, CI_FEATURE] = FEATURES;

// docs pages
// The site links these docs pages, which DOCS_ROUTES does not name.
const DOCS_PAGES = {
    codingAgents: '/docs/coding-agents/',
    fixFindings: '/docs/run-checks/#fix-findings-automatically',
    hooks: '/docs/hooks/',
    ignore: '/docs/ignore/',
    runChecks: '/docs/run-checks/',
} as const;

// guide columns
// Each link names the page that it opens, so the links of a page tell their targets apart.
const CHECKS_COLUMN = {
    mark: { icon: 'list' },
    title: 'Checks reference',
    text: 'Every check, the stage it runs at, and its level.',
    link: { label: 'Read the checks reference', href: DOCS_ROUTES.checks },
} as const satisfies GuideColumn;
export const GUIDES_TITLE = 'In the docs';
const QUICKSTART_LINK = { label: 'Read the quickstart', href: DOCS_ROUTES.quickstart } as const;

// feature pages
export const FEATURE_PAGES = {
    hooks: {
        title: `${HOOKS_FEATURE.name} · ${SITE_TITLE}`,
        art: 'feature-hooks.jpg',
        heading: ['Checks before', 'commit and push'],
        lead: 'gspot installs pre-commit, pre-push, and commit-msg hooks in `.gspot/hooks/`. A finding stops the commit or the push.',
        docs: { label: 'Hooks docs', href: DOCS_PAGES.hooks },
        sections: [
            {
                title: ['Only what', 'you staged'],
                text: 'The pre-commit hook checks the staged version of each file. Unstaged changes wait for their own commit.',
                link: { label: 'Run checks', href: DOCS_PAGES.runChecks },
            },
            {
                title: ['Whole-project', 'checks at push'],
                text: 'The pre-push hook runs the whole-project checks, such as tsc, Knip, the tests, and OSV-Scanner. It checks the newest commit of each branch, so a later commit can fix an earlier one.',
                link: { label: 'Stages', href: DOCS_ROUTES.stage },
            },
            {
                title: ['No session links', 'in the history'],
                text: 'The commit-msg hook blocks AI session links, plan steps, home folder paths, and `Refs:` footers with no issue number.',
                link: { label: 'Commit checks', href: DOCS_ROUTES.checks },
            },
        ],
        columns: [
            {
                mark: { icon: 'zap' },
                title: 'Quickstart',
                text: 'Add gspot, run `gspot init`, and commit the setup.',
                link: QUICKSTART_LINK,
            },
            {
                mark: { icon: 'hook' },
                title: HOOKS_FEATURE.name,
                text: 'What each hook runs, and how to run the same checks by hand.',
                link: { label: 'Hooks docs', href: DOCS_PAGES.hooks },
            },
            CHECKS_COLUMN,
        ],
    },
    agents: {
        title: `${AGENTS_FEATURE.name} · ${SITE_TITLE}`,
        art: 'feature-agents.jpg',
        heading: ['Rules for', 'coding agents'],
        lead: `gspot picks the rule files your languages, frameworks, and level need from the ${String(new Set(CLI_REFERENCE.configurations.flatMap(({ ruleFiles }) => ruleFiles.map(({ path }) => path))).size)}\u{A0}it ships, writes them to \`.gspot/rules/\`, and lists them in AGENTS.md.`,
        docs: { label: 'Agent rules docs', href: DOCS_PAGES.codingAgents },
        sections: [
            {
                title: ['One setup', 'prompt'],
                text: 'Paste the prompt into Claude Code, Codex, or Cursor. The agent runs `gspot scan`, asks which level to use, and waits for your answer.',
                link: { label: 'Quickstart', href: DOCS_ROUTES.quickstart },
            },
            {
                title: ['Only the rules', 'your stack needs'],
                text: 'A repository that depends on react gets `REACT.md`, and only the scopes that use Tailwind get `TAILWIND.md`. AGENTS.md says when to read each file.',
                link: { label: 'Rule files', href: DOCS_PAGES.codingAgents },
            },
            {
                title: ['Same checks', 'as the hook'],
                text: 'AGENTS.md tells the agent to run `gspot check --staged --only commit`, the pre-commit checks, before it finishes, and to ask you before it runs `gspot ignore`.',
                link: { label: HOOKS_FEATURE.name, href: HOOKS_FEATURE.href },
            },
        ],
        columns: [
            {
                mark: { icon: 'zap' },
                title: 'Quickstart',
                text: 'Set gspot up by hand or with the setup prompt.',
                link: QUICKSTART_LINK,
            },
            {
                mark: { icon: 'bot' },
                title: 'Coding agents',
                text: 'Which agents read AGENTS.md, and what the block tells them.',
                link: { label: 'Agent rules docs', href: DOCS_PAGES.codingAgents },
            },
            CHECKS_COLUMN,
        ],
    },
    checks: {
        title: `${CHECKS_FEATURE.name} · ${SITE_TITLE}`,
        art: 'feature-checks.jpg',
        heading: [`${String(CLI_REFERENCE.checks.length)} checks,`, 'two levels'],
        lead: `${String(CLI_REFERENCE.checks.filter(({ tools }) => tools.length === 0).length)} of them are gspot's own code, such as \`postgres/row-level-security\`. The rest run a tool, such as ESLint, Ruff, or tsc.`,
        docs: { label: 'Checks reference', href: DOCS_ROUTES.checks },
        sections: [
            {
                title: ['Basic', 'or all'],
                text: `Basic checks for bugs, security problems, style, and formatting. All adds ${String(CLI_REFERENCE.checks.filter(({ check }) => check.level === 'all').length)}\u{A0}checks and ${String(CLI_REFERENCE.allLevelTools.length)}\u{A0}tools, whose rules can flag correct code.`,
                link: { label: 'Levels', href: DOCS_ROUTES.levels },
            },
            {
                title: ['One command,', 'every fixer'],
                text: '`gspot check --fix` runs the formatters and lint fixers on the files you name, then checks them again. A fix that breaks a file is undone.',
                link: { label: 'Fix findings', href: DOCS_PAGES.fixFindings },
            },
            {
                title: ['Explain', 'any rule'],
                text: '`gspot explain` takes a check, a lint rule, or a setting, and prints what it checks, why, and the fix. Given a file, it lists the checks that read it.',
                link: { label: 'Commands', href: DOCS_ROUTES.commands },
            },
        ],
        columns: [
            {
                mark: { icon: 'zap' },
                title: 'Quickstart',
                text: 'Try the checks on a copy with `gspot scan`.',
                link: QUICKSTART_LINK,
            },
            {
                mark: { icon: 'shield' },
                title: 'Ignore a finding',
                text: 'Let one finding pass, with a reason in gspot.toml.',
                link: { label: 'Read the ignore guide', href: DOCS_PAGES.ignore },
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
                title: ['Actions pinned', 'to a commit'],
                text: 'Each action is pinned to a commit hash, and the token can only read the repository. Copy this workflow, or run `gspot set ci.enabled true` to have gspot write it.',
                link: { label: 'CI docs', href: DOCS_ROUTES.ci },
            },
            {
                title: ['Only what', 'changed'],
                text: 'The lint job runs `gspot check --base` against the base of the pull request, so it checks only what changed. The tests run in full in their own job.',
                link: { label: 'Run checks', href: DOCS_PAGES.runChecks },
            },
            {
                title: ['Findings on', 'the pull request'],
                text: 'On GitHub, each finding shows as an annotation on its file and line, up to the limit GitHub sets for one step.',
                link: { label: 'CI docs', href: DOCS_ROUTES.ci },
            },
        ],
        columns: [
            {
                mark: { icon: 'zap' },
                title: 'Quickstart',
                text: 'Clear the first findings before you turn on CI.',
                link: QUICKSTART_LINK,
            },
            {
                mark: { icon: 'workflow' },
                title: CI_FEATURE.name,
                text: 'The workflow gspot writes, and the steps for your own pipeline.',
                link: { label: 'CI docs', href: DOCS_ROUTES.ci },
            },
            CHECKS_COLUMN,
        ],
    },
} as const satisfies Record<string, FeaturePage>;
