import { test, expect } from 'bun:test';
import { join, posix } from 'node:path';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import { isActive, planChecks } from '#cli/engine/plan/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { planSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { readMigrations, selectFrozenMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';

import {
    MIGRATION_FOLDERS,
    FROZEN_MIGRATION_CASES,
    FROZEN_MIGRATION_PATHS,
} from '#tests/config/configurations/database/postgres/migrations.ts';

test('postgres/migration-order reports a migration that does not parse at its line and column, and the other postgres checks skip', async () => {
    const path = 'migrations/1_teams.sql';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[postgres]\nfrozen_through = "all"\nclient_schemas = ["public"]\n',
        }),
        [path]: 'CREATE TABLE ;',
    });
    const checks = (readConfigurations().get('postgres')?.checks ?? [])
        .filter(({ command, runs }) => command === undefined && runs !== 'once')
        .map(({ id }) => id);
    expect(checks).toContain('postgres/migration-order');

    const failed = await runSandboxChecks(sandbox.path, { only: checks });

    const syntax = failed.report.checks.find(({ check }) => check === 'postgres/migration-order');
    expect(syntax?.status).toBe('failed');
    expect(syntax?.findings.map(({ file, line, column, rule }) => ({ file, line, column, rule }))).toStrictEqual([
        {
            file: path,
            line: 1,
            column: 14,
            rule: 'syntax',
        },
    ]);
    expect(
        failed.report.checks
            .filter(({ check }) => check !== 'postgres/migration-order')
            .map(({ check, status, findings, note }) => ({ check, status, findings, note })),
    ).toStrictEqual(
        checks
            .filter((check) => check !== 'postgres/migration-order')
            .map((check) => ({
                check,
                status: 'skipped',
                findings: [],
                note: expect.stringContaining('postgres/migration-order') as string,
            })),
    );
});

test.each([
    { only: ['postgres/grants'] },
    { only: ['postgres/definer-search-path'] },
    { only: ['postgres/grants', 'postgres/definer-search-path'] },
])('the first selected migration check reports a syntax error with $only', async ({ only }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/1_run.sql': 'CREATE FUNCTION public.invalid( RETURN BAD;\n',
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: [...only] });
    const rows = report.checks;
    expect(rows.map(({ check }) => check).toSorted()).toStrictEqual(only.toSorted());
    expect(rows[0]).toMatchObject({
        scope: '',
        status: 'failed',
        findings: [{ file: 'migrations/1_run.sql', line: 1, column: 43, rule: 'syntax' }],
    });
    expect(rows.slice(1).map(({ status, findings }) => ({ status, findings }))).toStrictEqual(
        only.slice(1).map(() => ({ status: 'skipped', findings: [] })),
    );
});

test.each(['', 'app'])('the default migration folders are read and a set folder replaces them in %j', async (scope) => {
    await using sandbox = await createGitSandbox({});
    const settings = buildSandboxSettings(['postgres'], { scopes: [{ path: 'app', configurations: ['postgres'] }] });
    await createFileTree(sandbox.path, { 'gspot.toml': settings });
    const folders = ['', 'app'].map((folder) =>
        Object.entries(MIGRATION_FOLDERS).map(([path, text]) => ({
            path: posix.join(folder, path),
            text: folder === '' ? text : text.replace('_table', '_child'),
        })),
    );
    await createFileTree(sandbox.path, Object.fromEntries(folders.flat().map(({ path, text }) => [path, text])));
    const expected = folders[scope === '' ? 0 : 1]!;
    using session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'postgres/migration-order', { scope });
    const { migrations } = await readMigrations(session, planned);
    expect(migrations.map(({ path, text }) => ({ path, text }))).toStrictEqual(expected.slice(0, 3));
    expect(
        planChecks(session, { stage: 'commit', only: ['postgres/squawk'] })
            .find((planned) => planned.scope.path === scope)!
            .files.map(({ path }) => path)
            .toSorted(compareText),
    ).toStrictEqual(
        expected
            .slice(0, 4)
            .map(({ path }) => path)
            .toSorted(compareText),
    );
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        `${settings}[postgres]\nmigrations_folder = "custom"\n[scope.postgres]\nmigrations_folder = "custom"\n`,
    );

    using replacedSession = await openSession(sandbox.path);
    const replacedInput = planSandboxCheck(replacedSession, 'postgres/migration-order', { scope });
    const { migrations: replacedMigrations } = await readMigrations(replacedSession, replacedInput);
    expect(replacedMigrations.map(({ path, text }) => ({ path, text }))).toStrictEqual([expected[4]!]);
    expect(
        planChecks(replacedSession, { stage: 'commit', only: ['postgres/squawk'] })
            .find((planned) => planned.scope.path === scope)!
            .files.map(({ path }) => path),
    ).toStrictEqual([posix.join(scope, 'custom/5_custom.sql')]);
});

test('the PostgreSQL checks plan a change to a migration and leave out a change to another SQL file', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        'migrations/1_teams.sql': 'CREATE TABLE teams (id int);\n',
        'queries/report.sql': 'SELECT 1;\n',
    });
    using session = await openSession(sandbox.path);
    const checks = (readConfigurations().get('postgres')?.checks ?? [])
        .filter(({ runs }) => runs !== 'once')
        .map(({ id }) => id);
    expect(checks).toContain('postgres/migration-dependencies');
    const listActiveChecks = (path: string) =>
        planChecks(session, { stage: 'any', only: checks, paths: [path] })
            .filter((planned) => isActive(planned))
            .map(({ check }) => check.id)
            .toSorted(compareText);
    expect(listActiveChecks('queries/report.sql')).toStrictEqual([]);
    expect(listActiveChecks('migrations/1_teams.sql')).toStrictEqual(checks.toSorted(compareText));
});

test.each(['prisma/migrations/20260101000000_init/migration.sql', 'drizzle/0001_init.sql'])(
    '%s is read by the PostgreSQL checks with its migration version',
    async (path) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['postgres']),
            [path]: 'GRANT ALL ON TABLE orders TO app_reader;\n',
        });
        using session = await openSession(sandbox.path);
        const planned = planSandboxCheck(session, 'postgres/migration-order');
        const { migrations } = await readMigrations(session, planned);
        expect(migrations.map(({ version }) => version)).toStrictEqual([
            path.startsWith('prisma/') ? '20260101000000' : '0001',
        ]);
    },
);

test('Flyway component versions remain distinct and dollar-quoted down markers stay inside their function', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/V1__first.sql': 'CREATE TABLE entries (id int);',
        'migrations/V1_1__second.sql':
            "CREATE FUNCTION sample() RETURNS text LANGUAGE sql AS $$\n-- migrate:down\nSELECT 'value';\n$$;\n-- migrate:down\nDROP TABLE entries;",
        'migrations/V1_10__later.sql': 'SELECT 1;',
        'migrations/V1_2__third.sql': 'SELECT 1;',
    });
    using session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'postgres/migration-order');
    const { migrations, findings } = await readMigrations(session, planned);
    expect(findings).toStrictEqual([]);
    expect(migrations.map(({ version }) => version)).toStrictEqual(['1', '1.1', '1.2', '1.10']);
    expect(migrations[1]?.text).toContain("SELECT 'value'");
    expect(migrations[1]?.text).not.toContain('DROP TABLE');
});

test.each([...FROZEN_MIGRATION_CASES])(
    'freeze version $through selects the frozen migrations',
    ({ through, frozen }) => {
        expect([...selectFrozenMigrations([...FROZEN_MIGRATION_PATHS], through)]).toStrictEqual([...frozen]);
    },
);

test.each(['V1.2', 'V1_2'])('the cutoff %s and migration names use the same numeric ordering', async (through) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables: `[postgres]\nfrozen_through = "${through}"\n` }),
        'migrations/V01.02__first.sql': 'SELECT 1;',
        'migrations/1_9items.sql': 'SELECT 2;',
        'migrations/V1_2__second.sql': 'SELECT 3;',
        'migrations/V1_9__third.sql': 'SELECT 4;',
        'migrations/9007199254740993_one.sql': 'SELECT 5;',
        'migrations/9007199254740992_two.sql': 'SELECT 6;',
    });
    using session = await openSession(sandbox.path);
    const { migrations, findings } = await readMigrations(
        session,
        planSandboxCheck(session, 'postgres/migration-order'),
    );
    expect(findings).toStrictEqual([]);
    expect(migrations.map(({ version }) => version)).toStrictEqual([
        '1',
        '01.02',
        '1.2',
        '1.9',
        '9007199254740992',
        '9007199254740993',
    ]);
    const names = migrations.map(({ path }) => path);
    expect([...selectFrozenMigrations(names, through)]).toStrictEqual(names.slice(0, 3));
    expect([...selectFrozenMigrations(names, '1')]).toStrictEqual(['migrations/1_9items.sql']);
    expect([...selectFrozenMigrations(names, '9007199254740992')]).toStrictEqual(names.slice(0, 5));
    const result = await runSandboxChecks(session, { only: ['postgres/migration-order'] });
    expect(result.report.checks).toMatchObject([
        { status: 'failed', findings: [{ file: 'migrations/V1_2__second.sql', rule: 'duplicate-version' }] },
    ]);
});

test('an existing numeric description that changes the ordering must be reviewed before replay', async () => {
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['postgres']),
            'migrations/1_9items.sql': 'SELECT 1;',
        },
        { commit: true },
    );
    const result = await runSandboxChecks(sandbox.path, { only: ['postgres/migration-order'] });
    expect(result.report.checks).toMatchObject([
        {
            status: 'failed',
            findings: [
                {
                    file: 'migrations/1_9items.sql',
                    rule: 'version',
                    message: expect.stringContaining('1.9. It now reads as 1.') as string,
                },
            ],
        },
    ]);
});

test.each(['app/[ui]/1_current.sql', 'app/[ui]/2_deleted.sql'])(
    'all migration checks select %s in its own scope',
    async (path) => {
        const configurations = ['postgres', 'supabase'];
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(configurations, {
                level: 'all',
                scopes: [
                    { path: 'other', configurations },
                    { path: 'app', configurations },
                ],
                tables: '[scope.postgres]\nmigrations_folder = "[ui]"\n',
            }),
            'app/[ui]/1_current.sql': 'SELECT 1;',
            'app/u/1_neighbor.sql': 'SELECT 2;',
            'app/supabase/config.toml': 'project_id = "demo"\n',
            'other/migrations/1_sibling.sql': 'SELECT 3;',
        });
        using session = await openSession(sandbox.path);
        const checks = readConfigurations()
            .get('postgres')!
            .checks.filter(({ runs }) => runs !== 'once')
            .map(({ id }) => id);
        const projects = new Set(['supabase/storage-policies', 'supabase/hook-dependencies']);
        const only = [...checks, ...projects];
        const active = planChecks(session, { stage: 'any', only, paths: [path] }).filter((planned) =>
            isActive(planned),
        );
        // A deletion triggers schema replay but leaves Squawk no changed file to read.
        const expected = path.endsWith('deleted.sql') ? only.filter((check) => check !== 'postgres/squawk') : only;
        expect(active.map(({ check }) => check.id).toSorted()).toStrictEqual(expected.toSorted());
        for (const planned of active) {
            expect(planned.scope.path).toBe('app');
            expect(
                listCheckedFiles(planned)
                    .map((file) => file.path)
                    .toSorted(),
            ).toStrictEqual(
                projects.has(planned.check.id)
                    ? ['app/[ui]/1_current.sql', 'app/supabase/config.toml']
                    : ['app/[ui]/1_current.sql'],
            );
        }
    },
);
