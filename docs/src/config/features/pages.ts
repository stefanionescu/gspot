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
    workflow: `${CLI_REFERENCE.routes.ci}#let-gspot-write-the-workflow`,
} as const;

// guide columns
// Each link names the page that it opens, so the links of a page tell their targets apart.
const CHECKS_COLUMN = {
    mark: { icon: 'list' },
    title: 'Checks reference',
    text: 'Find when each check runs and what it reports.',
    link: { label: 'Checks reference', href: CLI_REFERENCE.routes.checks },
} as const satisfies GuideColumn;
export const GUIDES_TITLE = 'Next steps';
const QUICKSTART_LINK = { label: 'Quickstart', href: CLI_REFERENCE.routes.quickstart } as const;

// feature pages
export const FEATURE_PAGES = {
    hooks: {
        art: 'feature-hooks.jpg',
        heading: 'Git hooks',
        lead: 'gspot checks staged changes, commit messages, and the commits you push. A failed check stops that Git operation.',
        docs: { label: 'Run hooks locally', href: DOCS_PAGES.hooks },
        sections: [
            {
                title: 'Before a commit',
                text: 'The hook reads the staged version of each file. Leave unfinished edits unstaged.',
                link: { label: 'Check staged changes', href: DOCS_PAGES.runChecks },
            },
            {
                title: 'Before a push',
                text: 'The push hook runs project checks such as type checks and tests. See the report for the branch and commit it checked.',
                link: { label: 'When checks run', href: CLI_REFERENCE.routes.stage },
            },
            {
                title: 'Commit messages',
                text: 'The message hook flags private paths and invalid issue references. Edit the message and retry the commit.',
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
                link: { label: 'Run hooks locally', href: DOCS_PAGES.hooks },
            },
            CHECKS_COLUMN,
        ],
    },
    agents: {
        art: 'feature-agents.jpg',
        heading: 'Rules for coding agents',
        lead: '`AGENTS.md` tells your agent which rules apply to a task and which checks to run.',
        docs: { label: 'Read the agent rules', href: DOCS_PAGES.codingAgents },
        sections: [
            {
                title: 'Set up with an agent',
                text: 'Give your agent the setup instructions. Review the scan and choose a check level before it changes your project.',
                link: { label: 'Setup prompt', href: CLI_REFERENCE.routes.setupPrompt },
            },
            {
                title: 'Find the right rule file',
                text: 'A React project gets `REACT.md`. If only one folder uses Tailwind, the Tailwind instructions name that folder.',
                link: { label: 'Read the agent rules', href: DOCS_PAGES.codingAgents },
            },
            {
                title: 'Check the staged changes',
                text: 'The agent runs `gspot check --staged --only commit` before it finishes. It asks before ignoring a finding.',
                link: { label: 'Run hooks locally', href: DOCS_PAGES.hooks },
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
                text: 'Find out how your agent reads `AGENTS.md`.',
                link: { label: 'Read the agent rules', href: DOCS_PAGES.codingAgents },
            },
            CHECKS_COLUMN,
        ],
    },
    checks: {
        art: 'feature-checks.jpg',
        heading: 'What gspot checks',
        lead: 'gspot can flag an unused import, a leaked secret, or a database table without row level security.',
        docs: { label: 'Checks reference', href: CLI_REFERENCE.routes.checks },
        sections: [
            {
                title: 'Choose a level',
                text: '`basic` covers common errors, security, and formatting. `all` adds stricter rules for naming, size, and structure.',
                link: { label: 'Compare levels', href: CLI_REFERENCE.routes.levels },
            },
            {
                title: 'Apply automatic fixes',
                text: '`gspot check --fix` applies available fixes and runs the checks again. Review the remaining findings and the diff.',
                link: { label: 'Fix findings', href: DOCS_PAGES.fixFindings },
            },
            {
                title: 'Find out why a check failed',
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
                text: 'Record why one finding can stay in `gspot.toml`.',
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
                text: 'Run `gspot set ci.enabled true`. Review the generated workflow and commit it with the settings.',
                link: { label: 'Generate a workflow', href: DOCS_PAGES.workflow },
            },
            {
                title: 'Check a pull request',
                text: '`gspot check --base <ref>` selects changed files. Project checks can read a wider scope. The test job runs the full suite.',
                link: { label: 'Choose files to check', href: DOCS_PAGES.runChecks },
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
                text: 'Clear the first findings before you turn on CI.',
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
