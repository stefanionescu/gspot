import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { TARGET_SQL, DEPENDENCY_SQL } from '#tests/config/setup/languages.ts';
import { getBuiltInCheck, planSandboxCheck, runSandboxChecks, runMigrationCheck } from '#tests/setup/cli/checks.ts';

import {
    JOBS,
    CALLS,
    CHAIN,
    TALLY,
    TARGETS,
    INTO_SQL,
    BODY_CASES,
    CALL_CASES,
    NESTED_SQL,
    SAVEPOINTS,
    DYNAMIC_SQL,
    FORWARD_SQL,
    VISIBLE_SQL,
    COLUMN_TYPES,
    REPLACED_SQL,
    OPERATOR_SQL,
    EXTENSION_SQL,
    JOB_LIFETIMES,
    REQUEST_HOOK_SQL,
    OPERATOR_SIGNATURES,
    UNRESOLVED_COLUMN_TYPES,
} from '#tests/config/configurations/database/postgres/dependencies.ts';

test('numeric order, one finding per target and a frozen migration with two calls on the same line', async () => {
    const settings = { tables: '[postgres]\nfrozen_through="all"' };
    const findings = await runMigrationCheck(FORWARD_SQL, { ...settings, later: TARGETS });
    expect(findings).toMatchObject([
        { file: DEPENDENCY_SQL, line: 3, column: 8, rule: 'late-object' },
        { file: DEPENDENCY_SQL, line: 3, column: 20, rule: 'late-object' },
        { file: DEPENDENCY_SQL, line: 4, column: 6, rule: 'late-object' },
    ]);
    for (const [index, finding] of findings.entries()) {
        expect(finding.message).toContain('app.total()');
        expect(finding.message).toContain(`${TARGET_SQL}:${String(index + 1)}:1`);
    }
    expect(
        await runMigrationCheck(
            FORWARD_SQL.replace('CREATE FUNCTION', () => `${TARGETS}\nCREATE FUNCTION`),
            settings,
        ),
    ).toStrictEqual([]);
});

test.each(BODY_CASES)('locates lost in $body', async ({ body, caller }) => {
    const findings = await runMigrationCheck(body);
    expect(findings).toMatchObject([
        { rule: 'missing-object', file: DEPENDENCY_SQL, line: 1, column: body.indexOf('lost') + 1 },
    ]);
    expect(findings[0]!.message).toContain(caller);
    expect(findings[0]!.message).toContain('lost');
});

test.each(CALL_CASES)('checks $sql with the visible signatures', async ({ sql, expected }) => {
    const findings = await runMigrationCheck(`${CALLS}\n${sql}`);
    expect(findings.map(({ rule }) => rule)).toStrictEqual(expected);
    for (const finding of findings) expect(finding.line).toBe(CALLS.split('\n').length + 1);
});

test.each(['\n', '\r\n'])(
    'keeps positions through nested strings and multibyte text with %j endings',
    async (ending) => {
        const lines = NESTED_SQL.split('\n');
        const findings = await runMigrationCheck(lines.join(ending));
        expect(findings).toMatchObject([
            { rule: 'missing-object', file: DEPENDENCY_SQL, line: 5, column: lines[4]!.indexOf('missing') + 1 },
            { rule: 'missing-object', file: DEPENDENCY_SQL, line: 6, column: lines[5]!.indexOf('next_missing') + 1 },
        ]);
    },
);

test.each(['\n', '\r\n'])('a table after a multibyte INTO target keeps its column with %j endings', async (ending) => {
    const lines = INTO_SQL.split('\n');
    const sql = lines.join(ending);
    const table = 'CREATE TABLE public.assets(id int);';
    const findings = await runMigrationCheck(sql, { later: table });
    expect(findings).toMatchObject([
        { rule: 'late-object', file: DEPENDENCY_SQL, line: 4, column: lines[3]!.indexOf('public.assets') + 1 },
    ]);
    expect(findings[0]!.message).toContain('public.assets');
    expect(await runMigrationCheck(table + ending + sql)).toStrictEqual([]);
});

test('dropping an operator preserves the function with the same name and argument types', async () => {
    expect(await runMigrationCheck(OPERATOR_SQL)).toStrictEqual([]);
    const broken = OPERATOR_SQL.replace('LEFTARG = integer', 'LEFTARG = bigint');
    expect(await runMigrationCheck(broken)).toMatchObject([{ rule: 'wrong-signature', line: 2, column: 39 }]);
});

test('an operator needs its function with the exact operand types before registration', async () => {
    const findings = await runMigrationCheck(OPERATOR_SIGNATURES);
    expect(findings).toMatchObject([
        { rule: 'wrong-signature', line: 2, column: 40 },
        { rule: 'late-object', line: 3, column: 72 },
    ]);
    expect(findings[0]!.message).toContain('function positive(int4)');
    expect(findings[1]!.message).toContain(`${DEPENDENCY_SQL}:4:1`);
    const [positive, prefix, binary, same] = OPERATOR_SIGNATURES.replace('n bigint', 'n integer').split('\n', 4);
    expect(await runMigrationCheck([positive, prefix, same, binary].join('\n'))).toStrictEqual([]);
});

test('a column type binds at declaration and each later signature uses the current column', async () => {
    const findings = await runMigrationCheck(COLUMN_TYPES);
    expect(findings).toMatchObject([
        { rule: 'late-object', line: 9, column: 8 },
        { rule: 'wrong-signature', line: 15, column: 8 },
    ]);
    expect(findings[0]!.message).toContain(`${DEPENDENCY_SQL}:10:1`);
    expect(findings[1]!.message).toContain(`${DEPENDENCY_SQL}:13:1`);
});

test('column types distinguish a missing field, a later table and an unknown view shape', async () => {
    const findings = await runMigrationCheck(UNRESOLVED_COLUMN_TYPES);
    expect(findings).toMatchObject([
        { rule: 'invalid-field', line: 2, column: 26 },
        { rule: 'late-object', line: 3, column: 33 },
        { rule: 'needs-evidence', line: 6, column: 29 },
        { rule: 'needs-evidence', line: 7, column: 8 },
    ]);
    expect(findings[0]!.message).toContain('items.wrong');
    expect(findings[1]!.message).toContain(`${DEPENDENCY_SQL}:4:1`);
    expect(findings[2]!.message).toContain('external_data.id');
});

test('distinguishes unknown values from unknown identifiers in format', async () => {
    const findings = await runMigrationCheck(DYNAMIC_SQL);
    expect(findings).toMatchObject([
        { rule: 'missing-object', line: 3 },
        { rule: 'needs-evidence', line: 4 },
    ]);
    expect(findings[0]!.message).toContain('absent');
    expect(findings[1]!.message).toContain('EXECUTE');
});

test('a quoted schema containing a dot is visible only in the routine that sets its path', async () => {
    const findings = await runMigrationCheck(VISIBLE_SQL);
    expect(findings).toMatchObject([{ rule: 'missing-object', line: 9 }]);
    expect(findings[0]!.message).toContain('"Events"');
});

test('keeps uses in both bodies across a replacement, rename and recreation', async () => {
    const findings = await runMigrationCheck(REPLACED_SQL);
    expect(findings).toMatchObject([
        { rule: 'missing-object', line: 1 },
        { rule: 'missing-object', line: 2 },
        { rule: 'missing-object', line: 4 },
        { rule: 'late-object', line: 6 },
    ]);
    expect(findings[2]!.message).toContain(`${DEPENDENCY_SQL}:3:1`);
    expect(findings[3]!.message).toContain(`${DEPENDENCY_SQL}:7:1`);
});

test('a new extension supplies only its own names, between installation and drop', async () => {
    const findings = await runMigrationCheck(EXTENSION_SQL);
    expect(findings).toMatchObject([
        { rule: 'late-object', line: 1 },
        { rule: 'missing-object', line: 3 },
        { rule: 'missing-object', line: 5 },
    ]);
    expect(findings[0]!.message).toContain(`${DEPENDENCY_SQL}:2:1`);
    expect(findings[1]!.message).toContain('unknown_function');
});

test('the same savepoint name can be reused and rolled back twice before release', async () => {
    expect(await runMigrationCheck(SAVEPOINTS)).toMatchObject([
        { rule: 'missing-object', line: 7 },
        { rule: 'missing-object', line: 12 },
    ]);
    expect(await runMigrationCheck('SAVEPOINT x; RELEASE x; ROLLBACK TO x; SELECT lost();')).toMatchObject([
        { rule: 'invalid-input', column: 25 },
    ]);
});

test('chain restores settings and names, and an explicit transaction needs both boundaries', async () => {
    const tables = '[postgres]\nassume_in_transaction=false';
    expect(await runMigrationCheck(CHAIN, { tables })).toMatchObject([
        { rule: 'missing-object', line: 7 },
        { rule: 'missing-object', line: 9 },
    ]);
    for (const sql of ['BEGIN; SELECT 1;', 'COMMIT;', 'BEGIN; BEGIN;', 'SAVEPOINT missing;']) {
        expect(await runMigrationCheck(sql, { tables })).toMatchObject([{ rule: 'invalid-input' }]);
    }
});

test('different jobs that call the same function retain their names and positions', async () => {
    const findings = await runMigrationCheck(JOBS, { later: TALLY });
    expect(findings).toMatchObject([
        { rule: 'job-target', line: 1 },
        { rule: 'job-target', line: 2 },
        { rule: 'needs-evidence', line: 3 },
        { rule: 'job-target', line: 4 },
    ]);
    expect(findings[0]!.message).toContain('job daily');
    expect(findings[1]!.message).toContain('job hourly');
    expect(findings[0]!.message).toContain(`${TARGET_SQL}:1:1`);
    expect(findings[3]!.message).toContain('procedure tally');
});

test('only active job names conflict and only live registrations belong in the final file', async () => {
    const sql = `${TALLY}\n${JOB_LIFETIMES}`;
    const tables = '[postgres]\njobs_last=true';
    expect(await runMigrationCheck(sql, { tables })).toMatchObject([
        { line: 3, rule: 'duplicate-job' },
        { line: 7, rule: 'job-target' },
    ]);
    const findings = await runMigrationCheck(sql, { tables, later: 'SELECT 1;' });
    expect(findings).toMatchObject([
        { rule: 'duplicate-job', line: 3 },
        { rule: 'job-order', line: 5 },
        { rule: 'job-target', line: 7 },
        { rule: 'job-order', line: 9 },
    ]);
    expect(await runMigrationCheck(sql, { later: 'SELECT 1;' })).toMatchObject([
        { rule: 'duplicate-job' },
        { rule: 'job-target' },
    ]);
});

test('an assigned pre-request hook needs an earlier zero-argument call and a reset has no target', async () => {
    const findings = await runMigrationCheck(REQUEST_HOOK_SQL);
    expect(findings).toMatchObject([{ rule: 'hook-target', line: 1 }]);
    expect(findings[0]!.message).toContain(`${DEPENDENCY_SQL}:3:1`);
    expect(await runMigrationCheck(REQUEST_HOOK_SQL.replace(' DEFAULT 1', ''))).toMatchObject([
        { rule: 'hook-target', line: 1 },
        { rule: 'hook-target', line: 4 },
    ]);
});

test('changing source bytes at the same size discards the previous analysis', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        [DEPENDENCY_SQL]: TALLY,
        [TARGET_SQL]: 'SELECT tally();',
    });
    using session = await openSession(sandbox.path);
    const check = 'postgres/migration-dependencies';
    const planned = planSandboxCheck(session, check);
    const run = getBuiltInCheck(check);
    expect(await run(session, planned)).toStrictEqual([]);
    await writeFile(join(sandbox.path, DEPENDENCY_SQL), TALLY.replace('tally', 'other'));
    session.cache.sources.delete(DEPENDENCY_SQL);
    expect(await run(session, planned)).toMatchObject([{ file: TARGET_SQL, rule: 'missing-object' }]);
    await writeFile(join(sandbox.path, DEPENDENCY_SQL), TALLY);
    session.cache.sources.delete(DEPENDENCY_SQL);
    expect(await run(session, planned)).toStrictEqual([]);
});

test('rolled back regions and rollback-only files supply no forward definition', async () => {
    const check = 'postgres/migration-dependencies';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        [DEPENDENCY_SQL]: `SELECT 1;\n-- migrate:down\n${TALLY}`,
        'migrations/5_tally.down.sql': TALLY,
        [TARGET_SQL]: 'SELECT tally();',
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: [check] });
    expect(report.checks).toMatchObject([
        { check, scope: '', status: 'failed', findings: [{ file: TARGET_SQL, rule: 'missing-object' }] },
    ]);
});
