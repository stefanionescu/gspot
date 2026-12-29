import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import type { RunOptions } from '#cli/types/engine.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { TERMS_SOURCE } from '#tests/config/setup/languages.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { INVALID_RUNS, INCLUDE_FILES } from '#tests/config/configurations/database/postgres/test-runs.ts';

import {
    UNMATCHED_PATH_CASES,
    EXTGLOB_SCOPE_TABLES,
    CHILD_SCOPE_RULE_SAMPLE,
    EMPTY_IMPORT_RULE_CASES,
    UNSELECTED_IGNORE_CASES,
    FOLDERS_ONLY_RULE_SAMPLE,
    UNSELECTED_IGNORE_SAMPLE,
} from '#tests/config/configurations/general/gspot/unmatched-paths.ts';

test.each([...UNMATCHED_PATH_CASES])(
    'gspot/unmatched-paths reports each setting path without a tracked match: $name',
    async ({ files, settings, unmatched }) => {
        const { configurations, ...tables } = settings;
        await using sandbox = await createGitSandbox({
            ...files,
            'gspot.toml': buildSandboxSettings(configurations, {
                level: 'all',
                rules: true,
                tables: stringify(tables),
            }),
        });
        commitAll(sandbox.path);
        const findings = await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths');
        expect(findings.map((finding) => finding.message)).toStrictEqual(
            unmatched.map(([selector, where]) => expect.stringContaining(`${selector} under ${where} `) as string),
        );
        expect(findings).toMatchObject(
            unmatched.map(() => ({ check: 'gspot/unmatched-paths', file: 'gspot.toml', rule: 'unmatched-path' })),
        );
    },
);

test('an unmatched ignore path with an unescaped route group gets help to escape its brackets', async () => {
    const ignores = ['app/(missing)/**', 'gone/**']
        .map((path) => `[[ignore]]\ncheck = "structure/lone-files"\npaths = ["${path}"]\nreason = "A route group."\n`)
        .join('');
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript'], { tables: ignores }),
        'app/(legal)/terms/page.tsx': TERMS_SOURCE,
    });
    commitAll(sandbox.path);
    const unmatched = await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths');
    const [bracketed, unbracketed] = unmatched.map(({ message }) => message);
    expect(unmatched).toHaveLength(2);
    expect(bracketed).toStartWith(unbracketed!.replace('gone/**', 'app/(missing)/**'));
    expect(bracketed!.length).toBeGreaterThan(unbracketed!.length);
});

test('an unmatched ignore points at its written record', async () => {
    const text = buildSandboxSettings([], {
        tables: '\n[[ignore]]\npaths = ["missing/**"]\nreason = "This sample names an absent folder."\n',
    });
    await using sandbox = await createGitSandbox({ 'gspot.toml': text }, { commit: true });
    const findings = await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths');
    expect(findings).toMatchObject([
        { file: 'gspot.toml', line: text.split('\n').indexOf('paths = ["missing/**"]') + 1 },
    ]);
});

test('a scope pattern that starts at the repository root names its scope-relative form, and a typo does not', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [{ path: 'api', configurations: ['javascript'] }],
            tables: '[scope.javascript]\nentry_files = ["api/functions/*/index.js", "api/absent/*.js"]\n',
        }),
        'api/functions/send/index.js': 'export const ready = true;\n',
    });
    commitAll(sandbox.path);
    const findings = await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths');
    expect(findings.map(({ message }) => message)).toStrictEqual([
        'api/api/functions/*/index.js under scope.0.javascript.entry_files matches no tracked file or folder. A path in a [[scope]] table is relative to that scope, so write "functions/*/index.js".',
        'api/api/absent/*.js under scope.0.javascript.entry_files matches no tracked file or folder.',
    ]);
});

test('a pattern that starts at the escaped folder of a bracket scope names its scope-relative form', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            scopes: [{ path: 'sites/[brand]' }],
            tables: String.raw`test_files = ['sites/\[brand\]/e2e/**']`,
        }),
        'sites/[brand]/e2e/home.py': 'VALUE = 1\n',
    });
    commitAll(sandbox.path);
    const findings = await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths');
    expect(findings.map(({ message }) => message)).toStrictEqual([
        String.raw`sites/\[brand\]/sites/\[brand\]/e2e/** under scope.0.test_files matches no tracked file or folder. A path in a [[scope]] table is relative to that scope, so write "e2e/**".`,
    ]);
});

test('an import rule path that matches only folders matches no file of the rule', async () => {
    const text = buildSandboxSettings([], { tables: FOLDERS_ONLY_RULE_SAMPLE.tables });
    await using sandbox = await createGitSandbox({ ...FOLDERS_ONLY_RULE_SAMPLE.files, 'gspot.toml': text });
    commitAll(sandbox.path);
    expect(await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths')).toMatchObject([
        {
            rule: 'unmatched-path',
            line: text.split('\n').indexOf('paths = ["src/*"]') + 1,
            message: FOLDERS_ONLY_RULE_SAMPLE.message,
        },
    ]);
});

test('an extglob path that starts with !( is a glob, not a negation', async () => {
    const tables = stringify({ format: { override: [{ paths: ['!(generated)/**'], quotes: 'single' }] } });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['format'], { level: 'all', tables }),
        'src/kept.txt': 'kept\n',
    });
    commitAll(sandbox.path);
    expect(await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths')).toStrictEqual([]);
});

test('an extglob path that starts with !( in a scope table is a glob under the scope folder', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['format'], {
            level: 'all',
            scopes: [{ path: 'app' }],
            tables: EXTGLOB_SCOPE_TABLES,
        }),
        'app/src/kept.txt': 'kept\n',
    });
    commitAll(sandbox.path);
    expect(await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths')).toStrictEqual([]);
});

test('a negated path that names an existing file is matched', async () => {
    const paths = ['src/**', '!src/kept.txt', '!gone/**'];
    const tables = stringify({ format: { override: [{ paths, quotes: 'single' }] } });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['format'], { level: 'all', tables }),
        'src/kept.txt': 'kept\n',
    });
    commitAll(sandbox.path);
    const findings = await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths');
    expect(findings.map(({ rule, message }) => ({ rule, message }))).toStrictEqual([
        { rule: 'unmatched-path', message: expect.stringContaining('!gone/**') as string },
    ]);
});

test.each([...EMPTY_IMPORT_RULE_CASES])('$name', async ({ files, tables, findings }) => {
    const text = buildSandboxSettings([], { tables });
    await using sandbox = await createGitSandbox({ ...files, 'gspot.toml': text }, { commit: true });
    const lines = text.split('\n');
    const recordLine = lines.lastIndexOf('[[import_rule]]') + 1;
    const pathsLine = lines.findLastIndex((line) => line.startsWith('paths = ')) + 1;
    const reported = await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths');
    expect(reported.map(({ file, line, rule, message }) => ({ file, line, rule, message }))).toStrictEqual(
        findings.map((finding) => ({
            file: 'gspot.toml',
            line: finding.rule === 'unmatched-path' ? pathsLine : recordLine,
            ...finding,
        })),
    );
});

test('a full run and a commit that stages only gspot.toml report a rule that owns no file when the code sits in child scopes', async () => {
    const { files, scopes, tables, findings } = CHILD_SCOPE_RULE_SAMPLE;
    await using sandbox = await createGitSandbox({
        ...files,
        'gspot.toml': buildSandboxSettings([], { scopes, tables }),
    });
    commitAll(sandbox.path);
    const only = ['structure/import-rules', 'gspot/unmatched-paths'];
    const staged: Partial<RunOptions> = {
        stage: 'commit',
        only,
        selection: { content: 'index', paths: ['gspot.toml'] },
    };
    for (const options of [{ only }, staged]) {
        const { report } = await runSandboxChecks(sandbox.path, options);
        expect(report.checks.filter(({ check }) => check === 'structure/import-rules')).toMatchObject(
            options === staged
                ? []
                : [
                      { check: 'structure/import-rules', scope: 'apps/api', status: 'passed', findings: [] },
                      { check: 'structure/import-rules', scope: 'apps/web', status: 'passed', findings: [] },
                  ],
        );
        expect(report.checks.filter(({ check }) => check === 'gspot/unmatched-paths')).toMatchObject([
            { scope: '', status: 'failed' },
        ]);
        expect(
            report.checks.flatMap(({ check, findings: each }) => each.map(({ rule }) => ({ check, rule }))),
        ).toStrictEqual([...findings]);
    }
});

test('an ignore of a check that no scope selects reports unselected-check at its record, and an ignore of a check that the root or a child scope selects, or of an own check, does not', async () => {
    const { files, tables, message } = UNSELECTED_IGNORE_SAMPLE;
    const text = buildSandboxSettings([], { tables });
    await using sandbox = await createGitSandbox({ ...files, 'gspot.toml': text }, { commit: true });
    expect(await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths')).toMatchObject([
        { rule: 'unselected-check', line: text.split('\n').lastIndexOf('[[ignore]]') + 1, message },
    ]);
});

test.each([...UNSELECTED_IGNORE_CASES])('$name', async ({ files, tables, findings }) => {
    await using sandbox = await createGitSandbox({
        ...files,
        'gspot.toml': buildSandboxSettings(['bash'], { tables }),
    });
    commitAll(sandbox.path);
    const reported = await runSandboxCheck(sandbox.path, 'gspot/unmatched-paths');
    expect(reported.map(({ rule, message }) => ({ rule, message }))).toStrictEqual([...findings]);
});

test('the SQL reader leaves only the reported selectors to gspot/unmatched-paths', async () => {
    const tables = INVALID_RUNS;
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all', tables }),
            ...INCLUDE_FILES,
        },
        { commit: true },
    );
    const only = ['gspot/unmatched-paths', 'postgres/test-dependencies'];
    const { report } = await runSandboxChecks(sandbox.path, { only });
    expect(report.checks).toMatchObject([
        {
            check: only[1],
            scope: '',
            status: 'failed',
            findings: [{ file: 'gspot.toml', line: 6, rule: 'invalid-input' }],
        },
        {
            check: only[0],
            scope: '',
            status: 'failed',
            findings: [
                { file: 'gspot.toml', line: 5, rule: 'unmatched-path' },
                { file: 'gspot.toml', line: 7, rule: 'unmatched-path' },
                { file: 'gspot.toml', line: 7, rule: 'unmatched-path' },
            ],
        },
    ]);
    expect(report.checks[0]!.findings[0]!.message).toContain('harness');
});
