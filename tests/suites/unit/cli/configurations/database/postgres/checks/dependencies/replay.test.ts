import { test, expect } from 'bun:test';
import { rejects } from 'node:assert/strict';
import { openSession } from '#cli/engine/session.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { planSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { AUTH_HOOK, HOOK_FILE } from '#tests/config/configurations/platform/supabase.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { SETUP_ONLY, SETUP_PATH, OWNER_RUNS } from '#tests/config/configurations/database/postgres/test-runs.ts';
import { buildDependencyAnalysis } from '#cli/configurations/database/postgres/checks/dependencies/migrations.ts';

import {
    TALLY,
    TARGETS,
    TARGET_SQL,
    FORWARD_SQL,
    DEPENDENCY_SQL,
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
                [HOOK_FILE]: AUTH_HOOK,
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
            expect(report.checks).toHaveLength(4);
            for (const row of report.checks) {
                if (row.check === 'postgres/migration-order')
                    expect(row).toMatchObject({ scope: '', status: 'failed', findings: [{ file, rule, line }] });
                else {
                    expect(row).toMatchObject({ scope: '', status: 'skipped', findings: [] });
                    expect(row.note).toContain('postgres/migration-order');
                }
            }
        }
    },
);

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
