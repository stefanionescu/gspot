import { CLI_REFERENCE } from '@gspothq/cli/reference';
import type { GuideColumn, FeaturePage } from '#docs/types/sections.ts';

// docs pages
// The site links these docs pages, which CLI_REFERENCE.routes does not name.
const DOCS_PAGES = {
    codingAgents: '/docs/coding-agents/',
    explain: '/docs/run-checks/#explain-a-finding',
    fixFindings: '/docs/run-checks/#fix-findings-automatically',
    hooks: '/docs/hooks/',
    ignore: '/docs/ignore/',
    runChecks: '/docs/run-checks/',
    workflow: `${CLI_REFERENCE.routes.ci}#generate-a-workflow`,
} as const;

// guide columns
// Each link names the page that it opens, so the links of a page tell their targets apart.
const CHECKS_COLUMN = {
    mark: { icon: 'list' },
    title: 'Checks',
    text: 'Look up when each check runs and what it reports.',
    link: { label: 'Checks reference', href: CLI_REFERENCE.routes.checks },
} as const satisfies GuideColumn;
export const GUIDES_TITLE = 'Related guides';
const QUICKSTART_LINK = { label: 'Quickstart', href: CLI_REFERENCE.routes.quickstart } as const;

// feature pages
export const FEATURE_PAGES = {
    hooks: {
        art: 'feature-hooks.jpg',
        heading: 'Git hooks for commits and pushes',
        lead: 'Git hooks check staged files, commit messages, and the commits you push. A failed check stops the commit or push.',
        docs: { label: 'Git hooks guide', href: DOCS_PAGES.hooks },
        sections: [
            {
                title: 'Before a commit',
                text: 'The hook reads the staged version of each file. Leave unfinished edits unstaged.',
                link: { label: 'Check staged changes', href: DOCS_PAGES.runChecks },
            },
            {
                title: 'Before a push',
                text: 'The push hook runs type checks and tests. The report identifies the branch and commit.',
                link: { label: 'When checks run', href: CLI_REFERENCE.routes.stage },
            },
            {
                title: 'Commit messages',
                text: 'The message hook flags private file paths and invalid issue references. Edit the message and try again.',
                link: { label: 'Checks reference', href: CLI_REFERENCE.routes.checks },
            },
        ],
        columns: [
            {
                mark: { icon: 'zap' },
                title: 'Quickstart',
                text: 'Install gspot and review your first results.',
                link: QUICKSTART_LINK,
            },
            {
                mark: { icon: 'hook' },
                title: 'Git hooks',
                text: 'Run the same checks by hand before a commit or push.',
                link: { label: 'Git hooks guide', href: DOCS_PAGES.hooks },
            },
            CHECKS_COLUMN,
        ],
    },
    agents: {
        art: 'feature-agents.jpg',
        heading: 'Rules for coding agents',
        lead: '`AGENTS.md` tells your agent which rules apply to a task and which checks to run.',
        docs: { label: 'Agent rules guide', href: DOCS_PAGES.codingAgents },
        sections: [
            {
                title: 'Agent setup',
                text: 'Ask your agent to scan a copy of the project. Review the report and approve the changes before it installs gspot.',
                link: { label: 'Review the prompts', href: CLI_REFERENCE.routes.setupPrompt },
            },
            {
                title: 'Rules by folder',
                text: 'A React project gets `REACT.md`. If only one folder uses Tailwind, `AGENTS.md` limits the Tailwind rules to that folder.',
                link: { label: 'Agent rules guide', href: DOCS_PAGES.codingAgents },
            },
            {
                title: 'Check the staged changes',
                text: 'The instructions tell the agent to run `gspot check --staged --only commit` and ask before adding exceptions.',
                link: { label: 'Git hooks guide', href: DOCS_PAGES.hooks },
            },
        ],
        columns: [
            {
                mark: { icon: 'zap' },
                title: 'Quickstart',
                text: 'Run the setup commands yourself or copy a prompt for your agent.',
                link: QUICKSTART_LINK,
            },
            {
                mark: { icon: 'bot' },
                title: 'Agent rules',
                text: 'Add your own instructions to `AGENTS.md`.',
                link: { label: 'Agent rules guide', href: DOCS_PAGES.codingAgents },
            },
            CHECKS_COLUMN,
        ],
    },
    checks: {
        art: 'feature-checks.jpg',
        heading: 'What gspot checks',
        lead: 'gspot can flag an unused import, a secret in a file, or a database table without row security.',
        docs: { label: 'Checks reference', href: CLI_REFERENCE.routes.checks },
        sections: [
            {
                title: 'Choose a level',
                text: '`basic` covers common errors, security, and formatting. `all` adds stricter rules for naming, size, and structure.',
                link: { label: 'Compare levels', href: CLI_REFERENCE.routes.levels },
            },
            {
                title: 'Apply automatic fixes',
                text: 'Run `gspot check --fix <file>` to apply fixes and rerun checks. Review the diff and any remaining findings.',
                link: { label: 'Fix findings', href: DOCS_PAGES.fixFindings },
            },
            {
                title: 'Explain a failure',
                text: 'Run `gspot explain <check>` for the rule, an example, and a fix. Pass a file path to see which checks read it.',
                link: { label: 'Explain a check', href: DOCS_PAGES.explain },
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
                text: 'Record the reason for an exception in `gspot.toml`.',
                link: { label: 'Explain an exception', href: DOCS_PAGES.ignore },
            },
            CHECKS_COLUMN,
        ],
    },
    ci: {
        art: 'feature-ci.jpg',
        heading: 'Run gspot in CI',
        lead: 'Add gspot to an existing pipeline or generate a workflow for GitHub or GitLab.',
        docs: { label: 'Configure CI', href: CLI_REFERENCE.routes.ci },
        sections: [
            {
                title: 'Generate a workflow',
                text: 'Run `gspot set ci.enabled true` to generate a GitHub Actions workflow. Review it and commit it with `gspot.toml`.',
                link: { label: 'Generate a workflow', href: DOCS_PAGES.workflow },
            },
            {
                title: 'Check a pull request',
                text: '`gspot check --base <ref>` selects changed files. Some checks read the whole project. The test job runs each selected suite in full.',
                link: { label: 'Select files', href: DOCS_PAGES.runChecks },
            },
            {
                title: 'Find a failure on GitHub',
                text: 'Open the failed step for the full report. GitHub also shows annotations beside affected lines.',
                link: { label: 'Troubleshoot failures', href: CLI_REFERENCE.routes.troubleshooting },
            },
        ],
        columns: [
            {
                mark: { icon: 'zap' },
                title: 'Quickstart',
                text: 'Run checks locally before enabling CI.',
                link: QUICKSTART_LINK,
            },
            {
                mark: { icon: 'workflow' },
                title: 'Continuous integration',
                text: 'Add gspot to your existing pipeline.',
                link: { label: 'Configure CI', href: CLI_REFERENCE.routes.ci },
            },
            CHECKS_COLUMN,
        ],
    },
} as const satisfies Record<string, FeaturePage>;
