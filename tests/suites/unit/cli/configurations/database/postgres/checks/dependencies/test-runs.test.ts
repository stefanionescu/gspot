import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { symlink, writeFile } from 'node:fs/promises';
import { commitAll } from '#tests/setup/system/git.ts';
import { DEPENDENCY_SQL } from '#tests/config/setup/languages.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { TALLY } from '#tests/config/configurations/database/postgres/dependencies.ts';
import { runSandboxCheck, getBuiltInCheck, runSandboxChecks, planSandboxCheck } from '#tests/setup/cli/checks.ts';

import {
    APP_SEND,
    CASE_PATH,
    SETUP_ONLY,
    SETUP_PATH,
    OWNER_RUNS,
    READY_CASE,
    INCLUDE_SQL,
    ORDINARY_RUN,
    INVALID_RUNS,
    RETURNED_SQL,
    TEMPORARY_SQL,
    PARTIAL_READS,
    FORWARDED_SQL,
    INCLUDE_FILES,
    ORDERED_SETUP,
    ORDERED_FILES,
    COMMAND_CALLS,
    STATEMENT_ROWS,
    CHANGE_ROUTINE,
    REPEATED_SETUP,
    GUARDED_COMMAND,
    TEMPORARY_TABLES,
    CASE_REPLACEMENT,
} from '#tests/config/configurations/database/postgres/test-runs.ts';

async function checkRun(tables: string, files: Record<string, string>) {
    const settings = buildSandboxSettings(['postgres'], { tables, level: 'all' });
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': settings,
            ...files,
        },
        { commit: true },
    );
    return await runSandboxCheck(sandbox.path, 'postgres/test-dependencies');
}

test('includes resolve in place from each containing file and ignore commands in strings and comments', async () => {
    expect(await checkRun(SETUP_ONLY, INCLUDE_FILES)).toStrictEqual([]);
    const script = INCLUDE_SQL.replace('SELECT staged_value();', 'SELECT staged_value(), missing();');
    const findings = await checkRun(SETUP_ONLY, { ...INCLUDE_FILES, [SETUP_PATH]: script });
    expect(findings).toMatchObject([{ file: SETUP_PATH, rule: 'missing-object', line: 4, column: 24 }]);
});

test.each([
    [String.raw`\ir absent.pgsql`, 'invalid-include'],
    [String.raw`\ir ../outside.sql`, 'invalid-include'],
    [String.raw`\ir index.pgsql`, 'include-cycle'],
    [String.raw`\ir :other`, 'needs-evidence'],
])('a nested include names its parents when it reaches %s', async (command, rule) => {
    const findings = await checkRun(SETUP_ONLY, { ...INCLUDE_FILES, 'harness/helpers.pgsql': command });
    expect(findings).toMatchObject([{ file: 'harness/helpers.pgsql', rule, line: 1, column: 1 }]);
    expect(findings[0]!.message).toContain('harness/index.pgsql:3:1 → harness/sub/step.txt:1:1');
});

test('a repeated include replays the definition after its return and reports the second include', async () => {
    const script = '\\ir helpers.pgsql\n\\ir helpers.pgsql\n';
    const files = { ...INCLUDE_FILES, [SETUP_PATH]: script };
    const findings = await checkRun(SETUP_ONLY, files);
    expect(findings).toMatchObject([{ rule: 'duplicate-definition', file: 'harness/helpers.pgsql', line: 1 }]);
    expect(findings[0]!.message).toContain('harness/index.pgsql:2:1');
    expect(
        await checkRun(SETUP_ONLY, {
            ...files,
            'harness/helpers.pgsql': files['harness/helpers.pgsql'].replace('CREATE', 'CREATE OR REPLACE'),
        }),
    ).toStrictEqual([]);
});

test('an untracked replacement cannot provide an include', async () => {
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['postgres'], { tables: SETUP_ONLY }),
            [SETUP_PATH]: String.raw`\ir link.txt`,
        },
        { commit: true },
    );
    await writeFile(join(sandbox.path, 'harness/link.txt'), 'SELECT 1;');
    const findings = await runSandboxCheck(sandbox.path, 'postgres/test-dependencies');
    expect(findings).toMatchObject([{ rule: 'invalid-include', file: SETUP_PATH }]);
});

test.skipIf(process.platform === 'win32')('a tracked link is not a regular SQL input', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables: SETUP_ONLY }),
        [SETUP_PATH]: String.raw`\ir link.txt`,
        'harness/target.sql': 'SELECT 1;',
    });
    await symlink('target.sql', join(sandbox.path, 'harness/link.txt'));
    commitAll(sandbox.path);
    expect(await runSandboxCheck(sandbox.path, 'postgres/test-dependencies')).toMatchObject([
        { rule: 'invalid-include', file: SETUP_PATH },
    ]);
});

test('the first use can precede the definition in the next file or later in the same file', async () => {
    const findings = await checkRun(ORDERED_SETUP, ORDERED_FILES);
    expect(findings).toMatchObject([
        { rule: 'late-object', file: 'setup.pgsql', line: 1 },
        { rule: 'late-object', file: 'setup.pgsql', line: 2 },
        { rule: 'late-object', file: 'setup.pgsql', line: 2 },
    ]);
    expect(findings[0]!.message).toContain('finish.pgsql:1:1');
    expect(findings[1]!.message).toContain('setup.pgsql:3:1');
    expect(findings[2]!.message).toContain('committed');
});

test('setup repetition, overlapping cases and separate runs preserve their own multiplicity', async () => {
    const findings = await checkRun(REPEATED_SETUP, { 'a.pgsql': TALLY, [CASE_PATH]: 'SELECT tally();' });
    expect(findings.filter((row) => row.rule === 'duplicate-definition')).toMatchObject([{ file: 'a.pgsql' }]);
    expect(findings.filter((row) => row.rule === 'missing-object')).toMatchObject([
        { file: CASE_PATH },
        { file: CASE_PATH },
    ]);
    expect(findings).toHaveLength(3);
    expect(findings.map((row) => row.message).join(' ')).toContain('separate');
    expect(findings.map((row) => row.message).join(' ')).toContain('again');
});

test('case changes cannot leak across cases or mutate the migration schema', async () => {
    const settings = buildSandboxSettings(['postgres'], { tables: ORDINARY_RUN, level: 'all' });
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': settings,
            [DEPENDENCY_SQL]: TALLY,
            [SETUP_PATH]: 'SELECT tally();',
            [CASE_PATH]:
                'CREATE OR REPLACE FUNCTION tally() RETURNS int LANGUAGE sql RETURN missing(); DROP FUNCTION tally();',
            'cases/second.test.sql': 'SELECT tally();',
        },
        { commit: true },
    );
    const only = ['postgres/migration-dependencies', 'postgres/test-dependencies'];
    const { report } = await runSandboxChecks(sandbox.path, { only });
    expect(report.checks).toMatchObject([
        { check: only[0], scope: '', status: 'passed', findings: [] },
        { check: only[1], scope: '', status: 'failed', findings: [{ rule: 'missing-object', file: CASE_PATH }] },
    ]);
});

test('a nested routine can return a command without running it', async () => {
    const findings = await checkRun(ORDINARY_RUN, { [SETUP_PATH]: RETURNED_SQL, [CASE_PATH]: COMMAND_CALLS });
    expect(findings).toMatchObject([
        {
            rule: 'missing-object',
            file: CASE_PATH,
            line: 2,
            column: COMMAND_CALLS.split('\n', 2)[1]!.indexOf('called') + 1,
        },
    ]);
    expect(findings[0]!.message).toContain('called');
});

test('a SQL command and its reads come from the same VALUES row', async () => {
    const files = { [SETUP_PATH]: CHANGE_ROUTINE, [CASE_PATH]: STATEMENT_ROWS };
    expect(await checkRun(ORDINARY_RUN, files)).toStrictEqual([]);
    const sql = STATEMENT_ROWS.replace('FROM blue', 'FROM red');
    const findings = await checkRun(ORDINARY_RUN, { ...files, [CASE_PATH]: sql });
    expect(findings).toMatchObject([
        { rule: 'missing-object', file: CASE_PATH, line: 4, column: sql.split('\n', 4)[3]!.lastIndexOf('red') + 1 },
    ]);
});

test('an unknown read leaves the commands on either side visible', async () => {
    const findings = await checkRun(ORDINARY_RUN, { [SETUP_PATH]: CHANGE_ROUTINE, [CASE_PATH]: PARTIAL_READS });
    expect(findings).toMatchObject([
        { file: CASE_PATH, line: 2, rule: 'missing-object' },
        { file: CASE_PATH, line: 3, rule: 'needs-evidence' },
        { file: CASE_PATH, line: 4, rule: 'missing-object' },
    ]);
});

test('a fixed call inside a forwarded command still depends on its target at definition time', async () => {
    const findings = await checkRun(SETUP_ONLY, { [SETUP_PATH]: `${CHANGE_ROUTINE}\n${FORWARDED_SQL}` });
    expect(findings).toMatchObject([
        { file: SETUP_PATH, rule: 'late-object', column: FORWARDED_SQL.split('\n', 2)[1]!.indexOf('future_call') + 1 },
    ]);
    expect(findings[0]!.message).toContain('public.forward_query');
    expect(findings[0]!.message).toContain('future_call');
});

test('a word test selects the command that runs instead of trying to put SET inside a CTE', async () => {
    const findings = await checkRun(ORDINARY_RUN, {
        [SETUP_PATH]: GUARDED_COMMAND,
        [CASE_PATH]: "CALL run_sql('SET CONSTRAINTS ALL IMMEDIATE'); CALL run_sql(' select missing()');",
    });
    expect(findings).toMatchObject([{ file: CASE_PATH, line: 1, rule: 'missing-object' }]);
    expect(findings[0]!.message).toContain('missing');
});

test('a case replacement must use the temporary table that its case supplies', async () => {
    const files = {
        [SETUP_PATH]: "CREATE FUNCTION deliver() RETURNS void LANGUAGE sql AS 'SELECT 1';",
        [CASE_PATH]: CASE_REPLACEMENT,
    };
    expect(await checkRun(ORDINARY_RUN, files)).toStrictEqual([]);
    const missing = CASE_REPLACEMENT.replace('pg_temp.posts', 'pg_temp.other');
    const findings = await checkRun(ORDINARY_RUN, { ...files, [CASE_PATH]: missing });
    expect(findings).toMatchObject([{ file: CASE_PATH, line: 3, rule: 'missing-object' }]);
    expect(findings[0]!.message).toContain('pg_temp.other');
});

test('a nested setup procedure creates temporary relations at its call in one case', async () => {
    const files = { [SETUP_PATH]: TEMPORARY_TABLES, [CASE_PATH]: READY_CASE };
    expect(await checkRun(ORDINARY_RUN, files)).toStrictEqual([]);
    const second = 'cases/second.test.sql';
    const findings = await checkRun(ORDINARY_RUN, {
        ...files,
        [second]: 'SELECT read_results(); SELECT * FROM current_results;',
    });
    expect(findings).toMatchObject([
        { file: SETUP_PATH, line: 2, rule: 'missing-object' },
        { file: second, line: 1, rule: 'missing-object' },
    ]);
    expect(findings[0]!.message).toContain(second);
    expect(findings[0]!.message).toContain('pg_temp.results');
});

test('a protected helper executes a temporary wrapper and five reads, then restores the old signature', async () => {
    const files = { [DEPENDENCY_SQL]: APP_SEND, [SETUP_PATH]: CHANGE_ROUTINE, [CASE_PATH]: TEMPORARY_SQL };
    expect(await checkRun(ORDINARY_RUN, files)).toStrictEqual([]);
    for (const line of [6, 14]) {
        const lines = TEMPORARY_SQL.split('\n');
        lines[line - 1] = lines[line - 1]!.replace('public.saved', 'public.absent');
        const findings = await checkRun(ORDINARY_RUN, { ...files, [CASE_PATH]: lines.join('\n') });
        expect(findings).toMatchObject([
            { file: CASE_PATH, line, column: lines[line - 1]!.indexOf('public.absent') + 1, rule: 'missing-object' },
        ]);
        expect(findings[0]!.message).toContain('public.absent');
    }
    const after = TEMPORARY_SQL.replace("public.send('after'", "public.saved('after'");
    expect(await checkRun(ORDINARY_RUN, { ...files, [CASE_PATH]: after })).toMatchObject([
        { file: CASE_PATH, line: 17, rule: 'missing-object' },
    ]);
    const normal = CHANGE_ROUTINE.replace("RAISE EXCEPTION 'undo';", 'NULL;');
    expect(await checkRun(ORDINARY_RUN, { ...files, [CASE_PATH]: after, [SETUP_PATH]: normal })).toStrictEqual([]);
});

test('owners use their own migrations, even when the setup or case belongs to a child folder', async () => {
    const findings = await checkRun(OWNER_RUNS, {
        'setup.sql': 'SELECT tally();',
        'app/[ui]/1_first.sql': TALLY,
        'app/u/1_first.sql': 'SELECT missing();',
        'app/suites/setup.sql': 'SELECT tally();',
        'app/suites/one.case.sql': 'SELECT lost();',
    });
    expect(findings).toMatchObject([
        { file: 'setup.sql', rule: 'missing-object' },
        { file: 'app/suites/one.case.sql', rule: 'missing-object' },
    ]);
});

test('a missing or excluded selector and a folder are invalid even without the unmatched-path check', async () => {
    const findings = await checkRun(INVALID_RUNS, INCLUDE_FILES);
    expect(findings.map((row) => row.rule)).toStrictEqual(Array.from({ length: 4 }, () => 'invalid-input'));
    expect(findings.map((row) => row.line)).toStrictEqual([5, 6, 7, 7]);
});

test('a nested include is read again after a same-size edit in an open session', async () => {
    const file = 'harness/helpers.pgsql';
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all', tables: SETUP_ONLY }),
            ...INCLUDE_FILES,
        },
        { commit: true },
    );
    using session = await openSession(sandbox.path);
    const id = 'postgres/test-dependencies';
    const planned = planSandboxCheck(session, id);
    const check = getBuiltInCheck(id);
    expect(await check(session, planned)).toStrictEqual([]);
    await writeFile(join(sandbox.path, file), INCLUDE_FILES[file].replace('staged_value', 'edited_value'));
    session.cache.sources.delete(file);
    expect(await check(session, planned)).toMatchObject([
        { file: SETUP_PATH, rule: 'missing-object' },
        { file: 'harness/last step.pgsql', rule: 'missing-object' },
    ]);
});
