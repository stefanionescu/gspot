import { remember } from '#cli/system/cache.ts';
import { listWrittenScopes } from '#cli/settings/scopes.ts';
import { findWrittenSetting } from '#cli/settings/values/written.ts';
import type { Scope, WrittenScopeTable } from '#cli/types/settings.ts';
import type { CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import type { DependencyAnalysis } from '#cli/types/configurations/postgres/dependencies.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { checkMigrations } from '#cli/configurations/database/postgres/checks/dependencies/replay.ts';

import {
    DEPENDENCY_RULES,
    SQL_TEST_RUNS_KEY,
    DEPENDENCY_EXPLANATIONS,
} from '#cli/config/configurations/postgres/dependencies.ts';
import type {
    Migration,
    MigrationIssue,
    MigrationCheck,
    MigrationSession,
} from '#cli/types/configurations/postgres/schema.ts';
import {
    TEST_DEPENDENCIES_CHECK,
    HOOK_DEPENDENCIES_CHECK,
    MIGRATION_DEPENDENCIES_CHECK,
} from '#cli/config/configurations/postgres/migrations.ts';

async function checkMigrationDependencies(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = await readParsedMigrations(session, planned);
    const analysis = await buildDependencyAnalysis(session, planned.scope, migrations);
    return analysis.findings;
}

export const POSTGRES_DEPENDENCY_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    [MIGRATION_DEPENDENCIES_CHECK]: { check: checkMigrationDependencies, explanations: DEPENDENCY_EXPLANATIONS },
};

export function listTestRunOwners(session: CheckSession): Array<{ scope: Scope; entry: WrittenScopeTable }> {
    const owners = listWrittenScopes(session.settings).filter(
        (entry) => findWrittenSetting(entry.table, SQL_TEST_RUNS_KEY) !== undefined,
    );
    return owners.map((entry) => {
        const scope = session.scopes.find((each) => each.path === entry.scopePath);
        if (scope === undefined) throw new Error('A SQL run has no owning scope.');
        return { scope, entry };
    });
}

export function getReplayIssue(
    session: CheckSession,
    active: readonly PlannedCheck[],
    scopePath: string,
    analysis: DependencyAnalysis,
): MigrationIssue {
    let reporter = HOOK_DEPENDENCIES_CHECK;
    if (active.some(({ scope, check }) => scope.path === scopePath && check.id === MIGRATION_DEPENDENCIES_CHECK))
        reporter = MIGRATION_DEPENDENCIES_CHECK;
    else if (
        active.some(({ check }) => check.id === TEST_DEPENDENCIES_CHECK) &&
        listTestRunOwners(session).some(({ scope }) => scope.path === scopePath)
    )
        reporter = TEST_DEPENDENCIES_CHECK;
    const findings = analysis.findings.filter((finding) => finding.rule === DEPENDENCY_RULES.input);
    return { reporter, reason: 'A migration has an invalid transaction boundary.', findings };
}

const ANALYSES = Symbol('SQL dependency analysis');

/**
The migration reader keys its array by owner, revision, ordered paths and source
buffers. Share only a successful analysis of that exact array across the checks.
*/
export async function buildDependencyAnalysis(
    session: MigrationSession,
    scope: Scope,
    migrations: readonly Migration[],
): Promise<DependencyAnalysis> {
    session.cancelSignal?.throwIfAborted();
    const entry = remember(session.cache, ANALYSES, migrations, (): { analysis?: Promise<DependencyAnalysis> } => ({}));
    entry.analysis ??= checkMigrations(session, scope, migrations);
    try {
        return await entry.analysis;
    } catch (error) {
        delete entry.analysis;
        throw error;
    }
}
