import { remember } from '#cli/system/cache.ts';
import type { Scope } from '#cli/types/settings.ts';
import type { CheckFinding, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import type { DependencyAnalysis } from '#cli/types/configurations/postgres/dependencies.ts';
import { DEPENDENCY_EXPLANATIONS } from '#cli/config/configurations/postgres/dependencies.ts';
import { MIGRATION_DEPENDENCIES_CHECK } from '#cli/config/configurations/postgres/migrations.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { checkMigrations } from '#cli/configurations/database/postgres/checks/dependencies/replay.ts';
import type { Migration, MigrationCheck, MigrationSession } from '#cli/types/configurations/postgres/schema.ts';

async function checkMigrationDependencies(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = await readParsedMigrations(session, planned);
    const analysis = await buildDependencyAnalysis(session, planned.scope, migrations);
    return analysis.findings;
}

export const POSTGRES_DEPENDENCY_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    [MIGRATION_DEPENDENCIES_CHECK]: { check: checkMigrationDependencies, explanations: DEPENDENCY_EXPLANATIONS },
};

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
