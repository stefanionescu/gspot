import { test, expect } from 'bun:test';
import { rejects } from 'node:assert/strict';
import { openSession } from '#cli/engine/session.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SUPABASE_CONFIG_PATH } from '#tests/config/setup/sandboxes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { AUTH_HOOK } from '#tests/config/configurations/platform/supabase.ts';
import { TARGET_SQL, DEPENDENCY_SQL } from '#tests/config/setup/languages.ts';
import { planSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { buildDependencyAnalysis } from '#cli/configurations/database/postgres/checks/dependencies/migrations.ts';

import {
    CHILD_RUNS,
    SETUP_ONLY,
    SETUP_PATH,
    OWNER_RUNS,
} from '#tests/config/configurations/database/postgres/test-runs.ts';
import {
    TALLY,
    TARGETS,
    FORWARD_SQL,
    INVALID_SAVEPOINT,
} from '#tests/config/configurations/database/postgres/dependencies.ts';

test('cancellation discards the partial analysis and a retry shares a finished projection', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        [DEPENDENCY_SQL]: FORWARD_SQL,
        [TARGET_SQL]: TARGETS,
    });
    using session = await openSession(sandbox.path);
    const planned = planSandboxCheck(session, 'postgres/migration-dependencies');
    const migrations = await readParsedMigrations(session, planned);
    const controller = new AbortController();
    session.cancelSignal = controller.signal;
    const interrupted = buildDependencyAnalysis(session, planned.scope, migrations);
    controller.abort();
    await rejects(interrupted, { name: 'AbortError' });
    session.cancelSignal = undefined;
    const retried = await buildDependencyAnalysis(session, planned.scope, migrations);
    expect(retried.findings.map((row) => row.rule)).toStrictEqual(['late-object', 'late-object', 'late-object']);
    expect(await buildDependencyAnalysis(session, planned.scope, migrations)).toBe(retried);
    expect(buildDatabaseSchema(migrations, session.cache).tables.has('app.events')).toBe(true);
    const reversed = await buildDependencyAnalysis(session, planned.scope, migrations.toReversed());
    expect(reversed.findings).toStrictEqual([]);
    expect(retried.findings).toHaveLength(3);
});

test.each([
    { rule: 'syntax', file: TARGET_SQL, sql: 'SELECT 1;\nCREATE TABLE ;', line: 2 },
    { rule: 'duplicate-version', file: 'migrations/2_tie.sql', sql: 'SELECT 1;', line: 1 },
    { rule: 'version', file: 'migrations/broken.sql', sql: 'SELECT 1;', line: 1 },
])(
    'one check owns $rule across all dependency readers, even with a partial parse',
    async ({ rule, file, sql, line }) => {
        await using sandbox = await createGitSandbox(
            {
                'gspot.toml': buildSandboxSettings(['supabase'], { level: 'all', tables: SETUP_ONLY }),
                [DEPENDENCY_SQL]: 'SELECT 1;',
                [file]: sql,
                [SETUP_PATH]: 'SELECT lost();',
                [SUPABASE_CONFIG_PATH]: AUTH_HOOK,
            },
            { commit: true },
        );
        const only = [
            'postgres/migration-order',
            'postgres/migration-dependencies',
            'postgres/test-dependencies',
            'supabase/hook-dependencies',
        ];
        for (const check of only) {
            const { report } = await runSandboxChecks(sandbox.path, { only: [check] });
            expect(report.checks).toMatchObject([
                { check, scope: '', status: 'failed', findings: [{ file, rule, line }] },
            ]);
        }
        for (const checks of [only, only.toReversed()]) {
            const { report } = await runSandboxChecks(sandbox.path, { only: checks });
            expect(report.exitCode).toBe(1);
            expect(report.checks).toMatchObject([
                { check: 'postgres/migration-order', scope: '', status: 'failed', findings: [{ file, rule, line }] },
                ...only.slice(1).map((check) => ({
                    check,
                    scope: '',
                    status: 'skipped',
                    findings: [],
                    note: expect.stringContaining('postgres/migration-order') as string,
                })),
            ]);
        }
    },
);

test('one selected check reports the invalid savepoint and migrations keep earlier findings', async () => {
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['supabase'], { level: 'all', tables: SETUP_ONLY }),
            [DEPENDENCY_SQL]: INVALID_SAVEPOINT,
            [SETUP_PATH]: 'SELECT lost();',
            [SUPABASE_CONFIG_PATH]: AUTH_HOOK,
        },
        { commit: true },
    );
    const migrations = 'postgres/migration-dependencies';
    const tests = 'postgres/test-dependencies';
    const hooks = 'supabase/hook-dependencies';
    const boundary = { file: DEPENDENCY_SQL, rule: 'invalid-input', line: 2, column: 1 };
    const earlier = { file: DEPENDENCY_SQL, rule: 'missing-object', line: 1 };
    for (const only of [[migrations], [tests], [hooks], [tests, hooks], [migrations, tests, hooks]]) {
        const { report } = await runSandboxChecks(sandbox.path, { only: only.toReversed() });
        const reporter = only[0]!;
        expect(report.exitCode).toBe(1);
        expect(report.checks).toMatchObject([
            {
                check: reporter,
                scope: '',
                status: 'failed',
                findings: reporter === migrations ? [earlier, boundary] : [boundary],
            },
            ...only.slice(1).map((check) => ({
                check,
                scope: '',
                status: 'skipped',
                findings: [],
                note: expect.stringContaining(reporter) as string,
            })),
        ]);
    }
});

test('test runs in a child scope leave an invalid savepoint at the root to the hook check', async () => {
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['supabase'], { level: 'all', tables: CHILD_RUNS }),
            [DEPENDENCY_SQL]: INVALID_SAVEPOINT,
            [SUPABASE_CONFIG_PATH]: AUTH_HOOK,
            'app/migrations/1_test.sql': TALLY,
            'app/setup.sql': 'SELECT tally();',
        },
        { commit: true },
    );
    const only = ['postgres/test-dependencies', 'supabase/hook-dependencies'];
    const { report } = await runSandboxChecks(sandbox.path, { only });
    expect(report.checks.find((row) => row.check === only[0])).toMatchObject({ status: 'passed', findings: [] });
    expect(report.checks.find((row) => row.check === only[1])).toMatchObject({
        scope: '',
        status: 'failed',
        findings: [{ file: DEPENDENCY_SQL, rule: 'invalid-input', line: 2, column: 1 }],
    });
});

test.each(['', 'app'])('a blocked migration owner in %j does not silence another owner', async (scope) => {
    const broken = 'CREATE TABLE ;';
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all', tables: OWNER_RUNS }),
            [DEPENDENCY_SQL]: scope === '' ? broken : TALLY,
            'app/[ui]/1_test.sql': scope === 'app' ? broken : TALLY,
            'app/suites/one.case.sql': 'SELECT tally();',
            'setup.sql': 'SELECT broken_root();',
            'app/suites/setup.sql': 'SELECT broken_child();',
        },
        { commit: true },
    );
    const only = ['postgres/migration-dependencies', 'postgres/test-dependencies'];
    const { report } = await runSandboxChecks(sandbox.path, { only });
    const reporter = report.checks.find((row) => row.check === only[0] && row.scope === scope);
    expect(reporter).toMatchObject({ scope, status: 'failed', findings: [{ rule: 'syntax' }] });
    const tests = report.checks.find((row) => row.check === only[1]);
    expect(tests).toMatchObject({
        scope: '',
        status: 'failed',
        findings: [{ file: scope === '' ? 'app/suites/setup.sql' : 'setup.sql', rule: 'missing-object' }],
    });
    expect(JSON.stringify(report)).toContain('reports where');
});
