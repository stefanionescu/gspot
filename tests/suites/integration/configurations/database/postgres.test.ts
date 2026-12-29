import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';
import { SQL_FILES, SQL_FAILURES, SQL_SETTINGS } from '#tests/config/setup/sandboxes.ts';
import { spawnGspot, parseRunResult, listFindingRows, parsePassingReport } from '#tests/setup/cli/commands.ts';

import {
    LAYOUT_FIXED_SQL,
    LAYOUT_UNFIXED_SQL,
    SQUAWK_SCOPE_SETTINGS,
    UNWRAPPED_MIGRATION_SQL,
    SQUAWK_ROOT_MIGRATION_PATH,
    SQUAWK_CHILD_MIGRATION_PATH,
} from '#tests/config/integration/postgres.ts';

test("Squawk uses each scope's assume_in_transaction setting", async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase'], { tables: SQUAWK_SCOPE_SETTINGS }),
        [SQUAWK_ROOT_MIGRATION_PATH]: UNWRAPPED_MIGRATION_SQL,
        [SQUAWK_CHILD_MIGRATION_PATH]: UNWRAPPED_MIGRATION_SQL,
    });

    const installed = await spawnGspot(sandbox.path, ['install']);
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const commandArguments = ['check', '--only', 'postgres/squawk', '--json'];
    const failed = await spawnGspot(sandbox.path, commandArguments);
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    const report = parseRunResult(failed).report;
    expect(report.checks).toMatchObject([
        { check: 'postgres/squawk', scope: '', status: 'failed' },
        { check: 'postgres/squawk', scope: 'transactional/child', status: 'passed', findings: [] },
    ]);
    expect(listFindingRows(report)).toStrictEqual([
        { file: SQUAWK_ROOT_MIGRATION_PATH, line: 3, rule: 'prefer-robust-stmts' },
    ]);
    await writeFile(
        join(sandbox.path, SQUAWK_ROOT_MIGRATION_PATH),
        UNWRAPPED_MIGRATION_SQL.replace('ADD COLUMN ', 'ADD COLUMN IF NOT EXISTS '),
    );
    const corrected = await spawnGspot(sandbox.path, commandArguments);
    expect(parsePassingReport(corrected).checks).toMatchObject([
        { check: 'postgres/squawk', scope: '' },
        { check: 'postgres/squawk', scope: 'transactional/child' },
    ]);
});

test('the migration layout fixes write SQL that SQLFluff accepts', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[format]\nprint_width = 140\n\n[postgres]\ncomment_width = 120\n',
        }),
        'migrations/1_layout.sql': LAYOUT_UNFIXED_SQL,
    });

    const installed = await spawnGspot(sandbox.path, ['install']);
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const checks = [
        'postgres/statement-layout',
        'postgres/grant-order',
        'postgres/list-layout',
        'postgres/comment-layout',
        'sql/sqlfluff',
    ];
    const only = ['--only', checks.join(','), '--json'];
    const fixed = await spawnGspot(sandbox.path, ['check', '--fix', ...only]);
    const expected = checks.toSorted().map((check) => ({ check, scope: '' }));
    expect(parsePassingReport(fixed).checks).toMatchObject(expected);
    expect(await readFile(join(sandbox.path, 'migrations/1_layout.sql'), 'utf8')).toBe(LAYOUT_FIXED_SQL);
    const checked = await spawnGspot(sandbox.path, ['check', ...only]);
    expect(parsePassingReport(checked).checks).toMatchObject(expected);
});

test.each(SQL_FAILURES.filter((sample) => sample.check.startsWith('postgres/')))(
    '$check agrees in text and JSON and accepts the repaired SQL',
    async ({ check, file, text, line, column, rule }) => {
        const settings = buildSandboxSettings(['supabase'], { level: 'all', tables: SQL_SETTINGS });
        await using sandbox = await createGitSandbox(
            { 'gspot.toml': settings, ...SQL_FILES, [file]: text },
            { commit: true },
        );
        const printed = await spawnGspot(sandbox.path, ['check', '--only', check]);
        expect(printed.code).toBe(1);
        expect(printed.stdout).toContain(`${file}:${String(line)}:${String(column)}`);
        expect(printed.stdout).toContain(rule);
        const expected = { file, line, column, rule };
        const corrected = { files: { [file]: SQL_FILES[file] } };
        await assertCheckSample(
            { root: sandbox.path, run: spawnGspot },
            { check, files: { [file]: text }, expected, corrected },
            runCheckOnChanges,
        );
    },
);
