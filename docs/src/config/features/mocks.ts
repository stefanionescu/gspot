import { CLI_REFERENCE } from '@gspothq/cli/reference';
import { EVALUATION_START } from '#docs/config/setup.ts';
import type { MockSpan, CodeLine, StagedFile, CheckRunRow, MockFinding } from '#docs/types/mocks.ts';

// agents mocks
// The rule files of a project with TypeScript, React, and SQL. The tree names the configuration that writes each one.
export const RULE_TREE = {
    project: 'orders-api',
    label: 'The rule files of a project',
    agents: { name: 'AGENTS.md', note: 'points to the rules' },
    settings: 'gspot.toml',
    rules: [
        '.gspot/rules/TYPESCRIPT.md',
        '.gspot/rules/JAVASCRIPT.md',
        '.gspot/rules/REACT.md',
        '.gspot/rules/SQL.md',
        '.gspot/rules/TESTING.md',
        '.gspot/rules/SECURITY.md',
        '.gspot/rules/WRITING.md',
    ],
} as const;
// The window shows the text of the runbook that the setup prompt points to, from the start of "Try gspot" to its scan,
// and a last line that marks the cut.
export const SETUP_RUNBOOK = {
    file: CLI_REFERENCE.urls.setup.replace(/^https:\/\//u, ''),
    label: 'The first steps of Try gspot in setup.md',
    promptTitle: 'Prompt',
    promptLabel: 'The setup prompt',
    copyLabel: 'Copy the setup prompt',
    excerpt: `${EVALUATION_START}\n\n…`,
    // The prompt and the runbook break into lines this wide, so each line fits its window on a wide screen.
    promptWidth: 56,
    excerptWidth: 56,
} as const;

// checks mocks
export const EXPLAIN_VIEW = {
    command: 'gspot explain',
    check: 'postgres/row-level-security',
    rule: 'row-security',
    terms: { description: 'Checks', why: 'Why', fix: 'Fix', example: 'Example' },
} as const;
export const LEVEL_SWITCH = {
    command: 'gspot list',
    label: 'Level',
    levels: ['basic', 'all'],
    checks: [
        'javascript/eslint',
        'typescript/tsc',
        'secrets/gitleaks-staged',
        'format/prettier',
        'naming/identifiers',
        'structure/long-files',
        'structure/jscpd',
        'prose/vale',
        'commits/commitlint',
    ],
} as const;

// ci mocks
export const ANNOTATION = {
    file: 'src/orders.ts',
    lines: [
        { number: 40, text: 'export async function exportOrders(account: Account) {' },
        { number: 41, text: '  const rows = await listOrders(account.id);' },
        { number: 42, text: '  writeCsv(rows, account.exportPath);' },
        { number: 43, text: '  return rows.length;' },
        { number: 44, text: '}' },
    ],
    line: 42,
    finding: {
        check: 'javascript/eslint',
        rule: '@typescript-eslint/no-floating-promises',
        message:
            'Promises must be awaited, end with a call to .catch, end with a call to .then with a rejection handler or be explicitly marked as ignored with the `void` operator.',
    },
} as const satisfies { file: string; lines: readonly CodeLine[]; line: number; finding: MockFinding };
export const DIFF_RUN = {
    title: 'gspot',
    label: 'The checks of a CI run',
    head: ['$ gspot check --base origin/main'],
    note: 'Checked the files changed since origin/main.',
    rows: [
        { check: 'javascript/eslint', detail: '4 files', state: 'passed' },
        { check: 'format/prettier', detail: '4 files', state: 'passed' },
        { check: 'typescript/tsc', detail: 'project', state: 'passed' },
        { check: 'dependencies/osv-scanner', detail: 'bun.lock', state: 'passed' },
        { check: 'python/ruff', detail: 'unchanged' },
        { check: 'docker/hadolint', detail: 'unchanged' },
        { check: 'sql/sqlfluff', detail: 'unchanged' },
    ],
} as const satisfies {
    title: string;
    label: string;
    head: readonly MockSpan[];
    note: string;
    rows: readonly CheckRunRow[];
};
// The view shows the first lines of the workflow that the docs give for your own pipeline, and the copy button copies
// all of it. A line longer than the width runs past the window on a desktop, so the view leaves it out.
export const WORKFLOW_FILE = {
    file: '.github/workflows/gspot.yml',
    label: 'The first lines of the workflow to copy',
    copyLabel: 'Copy the workflow',
    lines: 20,
    width: 56,
} as const;

// hooks mocks
export const COMMIT_MESSAGE = {
    file: 'COMMIT_EDITMSG',
    label: 'A commit message with a footer that names no issue',
    lines: [
        'feat(orders): add a CSV export',
        '',
        'The export streams rows so that big accounts do not time out.',
        '',
        'Refs: the export ticket',
    ],
    line: 5,
    finding: {
        check: 'commits/references',
        rule: 'issue-footer',
        // The finding shows each sentence on a line of its own.
        message:
            'Line 5 has a Refs: or Closes: footer without an issue number.\nWrite it as `Refs: #123`, or remove it.',
    },
} as const satisfies { file: string; label: string; lines: readonly string[]; line: number; finding: MockFinding };
export const PRE_PUSH = {
    title: 'pre-push',
    label: 'The checks of a push',
    head: [{ chip: 'origin/main' }, '3 commits, 9 files'],
    rows: [
        { check: 'typescript/tsc', detail: '4.1 s', state: 'passed' },
        { check: 'javascript/knip', detail: '2.3 s', state: 'passed' },
        { check: 'javascript/import-cycles', detail: '1.2 s', state: 'passed' },
        { check: 'dependencies/osv-scanner', detail: '0.9 s', state: 'passed' },
        { check: 'vitest/tests', detail: '6.8 s', state: 'blocked' },
        { check: 'gspot/weakenings', detail: '0.2 s', state: 'passed' },
    ],
} as const satisfies { title: string; label: string; head: readonly MockSpan[]; rows: readonly CheckRunRow[] };
export const STAGED_FILES = {
    hook: 'pre-commit',
    groups: { staged: 'Staged', unstaged: 'Not staged' },
    waiting: 'waits',
    files: [
        { status: 'M', path: 'src/orders.ts', state: 'blocked' },
        { status: 'A', path: 'src/orders/csv.ts', state: 'passed' },
        { status: 'M', path: 'src/api/routes.ts', state: 'passed' },
        { status: 'M', path: 'README.md', state: 'passed' },
        { status: 'M', path: 'src/legacy/report.ts' },
        { status: '?', path: 'notes/todo.md' },
    ],
} as const satisfies {
    hook: string;
    groups: { staged: string; unstaged: string };
    waiting: string;
    files: readonly StagedFile[];
};
