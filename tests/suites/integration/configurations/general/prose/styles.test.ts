import { test, expect } from 'bun:test';
import { join, posix } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import { compareText } from '#cli/system/text/order.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import type { FindingRow } from '#tests/types/setup.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { TYPO } from '#tests/config/setup/configurations.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { writeSandboxChanges } from '#tests/setup/sandboxes/changes.ts';
import { parseRunResult, listFindingRows, parsePassingReport } from '#tests/setup/cli/commands.ts';

import {
    STYLE_CASES,
    PROSE_SANDBOX,
    COMMENT_SOURCE,
    VOCABULARY_SOURCE,
    AGENT_INSTRUCTIONS,
    HEADING_CASE_GUIDE,
    PACKAGE_STYLE_CASES,
    SUPPRESSION_COMMENTS,
    VERSION_RANGE_SOURCE,
} from '#tests/config/integration/prose.ts';

const installedSandbox = createSharedSandbox(PROSE_SANDBOX);

function compareFindings(left: FindingRow, right: FindingRow): number {
    if (left.file !== right.file) return compareText(left.file, right.file);
    if (left.line !== right.line) return (left.line ?? 0) - (right.line ?? 0);
    return compareText(left.rule ?? '', right.rule ?? '');
}

test('Vale reports only the authored violation when AGENTS.md also contains the generated rules', async () => {
    const sandbox = installedSandbox();
    await using _change = await writeSandboxChanges(sandbox, { files: AGENT_INSTRUCTIONS });
    const instructions = await readFile(join(sandbox.root, 'AGENTS.md'), 'utf8');
    expect(instructions).toContain('`gspot unignore`');
    const result = await sandbox.run(sandbox.root, [
        'check',
        'AGENTS.md',
        '--only',
        'prose/vale,gspot/generated-files',
        '--json',
    ]);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const { report } = parseRunResult(result);
    const checks = report.checks.toSorted((left, right) => compareText(left.check, right.check));
    expect(checks).toMatchObject([
        { check: 'gspot/generated-files', status: 'passed', findings: [] },
        { check: 'prose/vale', status: 'failed', findings: [{ file: 'AGENTS.md', line: 3, rule: 'Google.We' }] },
    ]);
});

test('at level all, Vale skips ESLint and Stylelint directives and checks ordinary comment punctuation', async () => {
    const { root, run } = installedSandbox();
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['prose'], { level: 'all' }),
            'source.ts': [...SUPPRESSION_COMMENTS].join('\n'),
            'style.css': '/* stylelint-disable color-no-invalid-hex -- The vendor sheet keeps its names. */\n',
        },
    });
    const failed = await run(root, ['check', '--only', 'prose/vale', '--json']);
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    const failedRows = listFindingRows(parseRunResult(failed).report);
    expect(failedRows).toStrictEqual([{ file: 'source.ts', line: 5, rule: 'gspot.em-dashes' }]);
    await writeFile(join(root, 'source.ts'), '// Punctuation stays checked.\n');
    const corrected = await run(root, ['check', '--only', 'prose/vale', '--json']);
    expect(parsePassingReport(corrected).checks).toMatchObject([{ check: 'prose/vale', scope: '' }]);
});

test("Vale's version-range rule accepts a minimum version and reports vague ranges", async () => {
    const { root, run } = installedSandbox();
    await using _change = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['prose', 'markdown'], { level: 'all' }),
            'versions.md': VERSION_RANGE_SOURCE,
        },
    });

    const ranges = await run(root, ['check', '--only', 'prose/vale', '--json']);
    expect(ranges.code, ranges.stdout + ranges.stderr).toBe(1);
    const rangeRows = listFindingRows(parseRunResult(ranges).report);
    expect(rangeRows.filter(({ rule }) => rule === 'gspot.version-range')).toStrictEqual(
        [4, 5, 6].map((line) => ({ file: 'versions.md', line, rule: 'gspot.version-range' })),
    );
});

test("Vale's heading-case rule accepts a reviewed product name and reports title case in titles and headings", async () => {
    const { root, run } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['prose'], {
                level: 'all',
                tables: '[spelling]\nallowed_words = { Microsoft = "The guide names this browser.", Edge = "The guide names this browser." }\n',
            }),
            'guide.md': HEADING_CASE_GUIDE,
        },
    });
    const headings = await run(root, ['check', '--only', 'prose/vale', '--json']);
    expect(headings.code, headings.stdout + headings.stderr).toBe(1);
    const headingRows = listFindingRows(parseRunResult(headings).report);
    expect(headingRows).toStrictEqual(
        [2, 5, 11].map((line) => ({ file: 'guide.md', line, rule: 'gspot.heading-case' })),
    );
});

test('Vale reports the exact style violations in prose and leaves code examples alone', async () => {
    const sandbox = installedSandbox();
    const sources = Object.fromEntries(STYLE_CASES.map(({ path, source }) => [path, source]));
    await using _change = await writeSandboxChanges(sandbox, {
        files: { 'gspot.toml': buildSandboxSettings(['prose'], { level: 'all' }), ...sources },
    });
    const result = await sandbox.run(sandbox.root, [
        'check',
        '--only',
        'prose/vale',
        '--json',
        ...Object.keys(sources),
    ]);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const { report } = parseRunResult(result);
    expect(report.checks).toMatchObject([{ check: 'prose/vale', scope: '', status: 'failed' }]);
    const expected = STYLE_CASES.flatMap(({ path, findings }) =>
        findings.map(([line, rule]) => ({ file: path, line, rule })),
    );
    expect(listFindingRows(report).toSorted(compareFindings)).toStrictEqual(expected.toSorted(compareFindings));
});

test('prose/vale at level all runs the gspot package rules without the Microsoft and Red Hat packages', async () => {
    const { root, run } = installedSandbox();
    const sample = `${PACKAGE_STYLE_CASES.map(({ sample }) => sample).join('\n\n')}\n`;
    const path = 'sample.md';
    const settings = buildSandboxSettings(['prose'], { level: 'all' });
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: { 'gspot.toml': settings, [path]: sample },
    });

    const checked = await run(root, ['check', path, '--only', 'prose/vale', '--json']);
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    const expected = PACKAGE_STYLE_CASES.flatMap(({ findings }) =>
        findings.map(([line, rule]) => ({ file: path, line, rule })),
    );
    const checkedRows = listFindingRows(parseRunResult(checked).report);
    expect(checkedRows).toStrictEqual(expected);
    await writeFile(
        join(root, path),
        `# Guide

Read the guide.
`,
    );
    const corrected = await run(root, ['check', path, '--only', 'prose/vale', '--json']);
    expect(parsePassingReport(corrected).checks).toMatchObject([{ check: 'prose/vale', scope: '' }]);
});

test('Vale accepts the words listed in gspot.toml, and typos reports the misspelling, in a child scope', async () => {
    const scope = 'app';
    const { root, run } = installedSandbox();
    const settings = buildSandboxSettings(['prose', 'spelling'], {
        level: 'all',
        scopes: [{ path: scope, configurations: ['sql'] }],
        tables: '[spelling]\nallowed_words = { NebulaProduct = "The project product." }\n',
    });
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: { 'gspot.toml': settings, [join(scope, 'guide.md')]: VOCABULARY_SOURCE },
    });
    const commandArguments = ['check', '--only', 'prose/vale', '--only', 'spelling/typos', '--json'];
    const result = await run(root, commandArguments);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(
        parseRunResult(result).report.checks.flatMap(({ check, findings }) =>
            findings.map(({ file, line, rule }) => ({ check, file, line, rule })),
        ),
    ).toStrictEqual([{ check: 'spelling/typos', file: posix.join(scope, 'guide.md'), line: 5, rule: undefined }]);
    await writeFile(
        join(root, scope, 'guide.md'),
        VOCABULARY_SOURCE.replace(TYPO.receive, 'receive').replace("Avoid vale's and ajv's.", 'Use Vale and ajv.'),
    );
    const corrected = await run(root, commandArguments);
    expect(parsePassingReport(corrected).checks).toMatchObject([
        { check: 'prose/vale', scope: '' },
        { check: 'spelling/typos', scope: '' },
        { check: 'spelling/typos', scope },
    ]);
    await writeFile(
        join(root, scope, 'guide.md'),
        `# Guide

We shipped this change last week.
`,
    );
    const report = await run(root, ['check', '--only', 'prose/vale', '--json']);
    expect(report.code, report.stdout + report.stderr).toBe(1);
    const parsed = parseRunResult(report).report;
    expect(listFindingRows(parsed)).toContainEqual({
        file: posix.join(scope, 'guide.md'),
        line: 3,
        rule: 'Google.We',
    });
});

test('Vale accepts passive code comments and reports passive prose in Markdown', async () => {
    const { root, run } = installedSandbox();
    await using _sourceChange = await writeSandboxChanges(installedSandbox(), {
        files: {
            'gspot.toml': buildSandboxSettings(['prose'], { level: 'all' }),
            'source.ts': COMMENT_SOURCE,
            'guide.md': `# Guide

The file is generated by ESLint's parser.
`,
        },
    });
    const passive = await run(root, ['check', '--only', 'prose/vale', '--json']);
    expect(passive.code, passive.stdout + passive.stderr).toBe(1);
    const passiveRows = listFindingRows(parseRunResult(passive).report);
    expect(passiveRows.filter(({ file }) => file === 'source.ts')).toStrictEqual([]);
    expect(passiveRows.filter(({ rule }) => rule === 'Google.Passive')).toStrictEqual([
        { file: 'guide.md', line: 3, rule: 'Google.Passive' },
    ]);
});

test('prose/commit-message reports the word rules in a new commit message, and skips the comment lines of Git', async () => {
    const { root, run } = installedSandbox();
    const message = join(root, 'message.txt');
    await writeFile(
        message,
        `fix(cli): keep the file

We should simply retry.
# You should not read this.
`,
    );
    runGitStep(root, ['add', 'gspot.toml']);
    const commandArguments = ['check', '--hook', 'commit-msg', '--json', '--', message];
    const result = await run(root, commandArguments);
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const report = parseRunResult(result).report;
    const findings = report.checks.find(({ check }) => check === 'prose/commit-message')?.findings ?? [];
    expect(findings.map(({ rule }) => rule)).toStrictEqual(['gspot.modals', 'gspot.marketing']);
    expect(findings.every(({ message: text }) => text.startsWith('Line 3:'))).toBe(true);
    await writeFile(
        message,
        `fix(cli): keep the file

Retry once.
# You should not read this.
`,
    );
    const corrected = await run(root, commandArguments);
    expect(parsePassingReport(corrected).checks).toContainEqual(
        matchFields({ check: 'prose/commit-message', scope: '' }),
    );
});
