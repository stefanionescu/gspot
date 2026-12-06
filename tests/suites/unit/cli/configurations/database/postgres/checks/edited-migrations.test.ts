import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { rm, writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { BYTES_PER_KILOBYTE } from '#cli/config/system.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { TEAMS_TABLE_SQL, TEAMS_MIGRATION_PATH, MEMBERS_MIGRATION_PATH } from '#tests/config/setup/sandboxes.ts';
import { getBuiltInCheck, runSandboxCheck, planSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

import {
    NAME_COLUMN_SQL,
    CHILD_SCOPE_MIGRATIONS,
    REPLACEMENT_DRIFT_CASES,
    DRIFT_GUARD_ORDER_SAMPLE,
    CHILD_SCOPE_MIGRATION_PATH,
} from '#tests/config/configurations/database/postgres/migrations.ts';

const FROZEN_SETTINGS = buildSandboxSettings(['postgres'], { tables: '[postgres]\nfrozen_through = "all"\n' });

test.each([
    { change: 'edit', apply: (path: string) => writeFile(path, TEAMS_TABLE_SQL + NAME_COLUMN_SQL) },
    { change: 'deletion', apply: (path: string) => rm(path) },
])('edited-migrations compares a committed $change with the selected base revision', async ({ apply }) => {
    await using sandbox = await createGitSandbox(
        { 'gspot.toml': FROZEN_SETTINGS, [TEAMS_MIGRATION_PATH]: TEAMS_TABLE_SQL },
        { commit: true },
    );
    await writeFile(join(sandbox.path, MEMBERS_MIGRATION_PATH), 'SELECT 1;\n');
    const base = commitAll(sandbox.path, 'members');
    await apply(join(sandbox.path, TEAMS_MIGRATION_PATH));
    commitAll(sandbox.path, 'change');
    const session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'postgres/edited-migrations');
    expect(await getBuiltInCheck('postgres/edited-migrations')(session, planned)).toStrictEqual([]);
    const changed = await getBuiltInCheck('postgres/edited-migrations', { content: 'working-tree', base })(
        session,
        planned,
    );
    expect(changed.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: TEAMS_MIGRATION_PATH, rule: 'frozen' },
    ]);
});

test('edited-migrations reports a deleted committed migration with no line', async () => {
    await using sandbox = await createGitSandbox(
        { 'gspot.toml': FROZEN_SETTINGS, [TEAMS_MIGRATION_PATH]: TEAMS_TABLE_SQL },
        { commit: true },
    );
    await writeFile(join(sandbox.path, MEMBERS_MIGRATION_PATH), 'SELECT 1;\n');
    commitAll(sandbox.path, 'members');
    await rm(join(sandbox.path, TEAMS_MIGRATION_PATH));
    const findings = await runSandboxCheck(sandbox.path, 'postgres/edited-migrations');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: TEAMS_MIGRATION_PATH, line: undefined, rule: 'frozen' },
    ]);
});

test('edited-migrations reports only the old path of a renamed migration', async () => {
    await using sandbox = await createGitSandbox(
        { 'gspot.toml': FROZEN_SETTINGS, [TEAMS_MIGRATION_PATH]: TEAMS_TABLE_SQL },
        { commit: true },
    );
    runGitStep(sandbox.path, ['mv', TEAMS_MIGRATION_PATH, 'migrations/20240301_teams.sql']);
    const findings = await runSandboxCheck(sandbox.path, 'postgres/edited-migrations');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: TEAMS_MIGRATION_PATH, rule: 'frozen' },
    ]);
});

test.each(['migrations/20240201_teams.down.sql', 'queries/20240201_report.sql'])(
    'deleting the committed %s gives no finding',
    async (path) => {
        await using sandbox = await createGitSandbox(
            { 'gspot.toml': FROZEN_SETTINGS, [TEAMS_MIGRATION_PATH]: TEAMS_TABLE_SQL },
            { commit: true },
        );
        await createFileTree(sandbox.path, { [path]: 'SELECT 1;\n' });
        commitAll(sandbox.path, 'add');
        await rm(join(sandbox.path, path));
        expect(await runSandboxCheck(sandbox.path, 'postgres/edited-migrations')).toStrictEqual([]);
    },
);

test.each([
    {
        name: 'over repository.max_file_kilobytes',
        tables: '[repository]\nmax_file_kilobytes = 1\n',
        text: `-- ${'x'.repeat(BYTES_PER_KILOBYTE)}\n`,
    },
    {
        name: 'under a path-only ignore',
        tables: `[[ignore]]
check = "postgres/edited-migrations"
paths = ["migrations/2_members.sql"]
reason = "A generator writes it."
`,
        text: 'SELECT 1;\n',
    },
])('a committed migration $name is not reported as deleted', async ({ tables, text }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables }),
        'migrations/1_teams.sql': TEAMS_TABLE_SQL,
        'migrations/2_members.sql': text,
    });
    commitAll(sandbox.path);
    expect(await runSandboxCheck(sandbox.path, 'postgres/edited-migrations')).toStrictEqual([]);
});

test('a deleted migration of a child scope is reported once, by its own scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { scopes: [{ path: 'app', configurations: ['postgres'] }] }),
        ...CHILD_SCOPE_MIGRATIONS,
    });
    commitAll(sandbox.path);
    await rm(join(sandbox.path, CHILD_SCOPE_MIGRATION_PATH));
    const root = await runSandboxCheck(sandbox.path, 'postgres/edited-migrations', { scope: '' });
    const child = await runSandboxCheck(sandbox.path, 'postgres/edited-migrations', { scope: 'app' });
    expect(root).toStrictEqual([]);
    expect(child.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: CHILD_SCOPE_MIGRATION_PATH, rule: 'frozen' },
    ]);
});

test.each([
    {
        name: 'whose only change deletes a committed migration fails with the finding',
        change: (path: string) => {
            runGitStep(path, ['rm', '--quiet', TEAMS_MIGRATION_PATH]);
        },
        paths: [TEAMS_MIGRATION_PATH],
        expected: {
            exitCode: 1,
            checks: [
                {
                    check: 'postgres/edited-migrations',
                    status: 'failed',
                    findings: [{ file: TEAMS_MIGRATION_PATH, rule: 'frozen' }],
                },
            ],
        },
    },
    {
        name: 'leaves out a committed migration that the working tree deletes and the index keeps',
        change: async (path: string) => {
            await rm(join(path, TEAMS_MIGRATION_PATH));
            await writeFile(join(path, 'migrations/20240401_roles.sql'), 'SELECT 2;\n');
            runGitStep(path, ['add', 'migrations/20240401_roles.sql']);
        },
        paths: ['migrations/20240401_roles.sql'],
        expected: { exitCode: 0, checks: [{ check: 'postgres/edited-migrations', status: 'passed', findings: [] }] },
    },
])('a staged run $name', async ({ change, paths, expected }) => {
    await using sandbox = await createGitSandbox(
        { 'gspot.toml': FROZEN_SETTINGS, [TEAMS_MIGRATION_PATH]: TEAMS_TABLE_SQL },
        { commit: true },
    );
    await writeFile(join(sandbox.path, MEMBERS_MIGRATION_PATH), 'SELECT 1;\n');
    commitAll(sandbox.path, 'members');
    await change(sandbox.path);
    const { report } = await runSandboxChecks(sandbox.path, {
        stage: 'commit',
        only: ['postgres/edited-migrations'],
        selection: { content: 'index', paths: [...paths] },
    });
    expect<object>({
        exitCode: report.exitCode,
        checks: report.checks.map(({ check, status, findings }) => ({
            check,
            status,
            findings: findings.map(({ file, rule }) => ({ file, rule })),
        })),
    }).toStrictEqual(expected);
});

test('edited-migrations accepts committed migrations with CRLF line ends that the change leaves alone', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/1_a.sql': 'SELECT 1;\r\nSELECT 2;\r\n',
        'migrations/2_b.sql': 'SELECT 1;\r\n',
    });
    commitAll(sandbox.path);
    expect(await runSandboxCheck(sandbox.path, 'postgres/edited-migrations')).toStrictEqual([]);
});

test('edited-migrations reports an edited committed migration', async () => {
    await using sandbox = await createGitSandbox(
        { 'gspot.toml': FROZEN_SETTINGS, [TEAMS_MIGRATION_PATH]: TEAMS_TABLE_SQL },
        { commit: true },
    );
    await writeFile(join(sandbox.path, TEAMS_MIGRATION_PATH), TEAMS_TABLE_SQL + NAME_COLUMN_SQL);
    expect(await runSandboxCheck(sandbox.path, 'postgres/edited-migrations')).toStrictEqual([
        matchFields({ file: TEAMS_MIGRATION_PATH, line: 1, rule: 'frozen' }),
    ]);
});

test.each([
    'CREATE TABLE IF NOT EXISTS teams (id int);',
    'CREATE INDEX IF NOT EXISTS team_index ON teams (id);',
    'ALTER TABLE teams ADD COLUMN IF NOT EXISTS name text;',
])('edited-migrations reports the drift guard of %s', async (statement) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/1_tables.sql': `${statement}\n`,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/edited-migrations');
    expect(findings.map(({ rule, line }) => ({ rule, line }))).toStrictEqual([{ rule: 'drift-guard', line: 1 }]);
});

test('edited-migrations accepts IF NOT EXISTS on CREATE INDEX CONCURRENTLY', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/1_tables.sql': 'CREATE TABLE teams (id int);\n',
        'migrations/2_index.sql': 'CREATE INDEX CONCURRENTLY IF NOT EXISTS team_index ON teams (id);\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/edited-migrations')).toStrictEqual([]);
});

test.each([...REPLACEMENT_DRIFT_CASES])('edited-migrations with $name', async ({ tables, files, findings }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables }),
        ...files,
    });
    const reported = await runSandboxCheck(sandbox.path, 'postgres/edited-migrations');
    expect(reported.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual(
        findings.map((finding) => ({ ...finding, rule: 'drift-guard' })),
    );
});

test('edited-migrations reports the drift guards of a migration in statement order', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        ...DRIFT_GUARD_ORDER_SAMPLE.files,
    });
    const reported = await runSandboxCheck(sandbox.path, 'postgres/edited-migrations');
    expect(reported.map(({ line, message }) => ({ line, message }))).toStrictEqual([
        ...DRIFT_GUARD_ORDER_SAMPLE.findings,
    ]);
});

test('an ignore record of drift-guard drops the finding of CREATE OR REPLACE of a new function', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            tables: `[[ignore]]
check = "postgres/edited-migrations"
rule = "drift-guard"
reason = "The function replaces one that the platform creates."
`,
        }),
        'migrations/1_replace.sql':
            'CREATE OR REPLACE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n',
    });
    const reported = await runSandboxCheck(sandbox.path, 'postgres/edited-migrations');
    expect(reported.map(({ rule }) => rule)).toStrictEqual(['drift-guard']);
    const { report } = await runSandboxChecks(sandbox.path, { only: ['postgres/edited-migrations'] });
    expect(report.checks.map(({ status, findings }) => ({ status, findings }))).toStrictEqual([
        { status: 'passed', findings: [] },
    ]);
});

test('a drift guard in a frozen migration is not reported', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables: '[postgres]\nfrozen_through = "1"\n' }),
        'migrations/1_t.sql': 'CREATE TABLE IF NOT EXISTS teams (id int);\n',
        'migrations/2_i.sql': 'CREATE TABLE IF NOT EXISTS members (id int);\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/edited-migrations');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'migrations/2_i.sql', rule: 'drift-guard' },
    ]);
});

test('an edit below migrate:down of a committed migration is not reported', async () => {
    await using sandbox = await createGitSandbox(
        { 'gspot.toml': FROZEN_SETTINGS, [TEAMS_MIGRATION_PATH]: TEAMS_TABLE_SQL },
        { commit: true },
    );
    await writeFile(join(sandbox.path, TEAMS_MIGRATION_PATH), `${TEAMS_TABLE_SQL}-- migrate:down\nDROP TABLE teams;\n`);
    expect(await runSandboxCheck(sandbox.path, 'postgres/edited-migrations')).toStrictEqual([]);
});
