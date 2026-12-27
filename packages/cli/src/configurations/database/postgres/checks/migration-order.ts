import type { PlannedCheck, CheckFinding, CheckSession } from '#cli/types/engine.ts';
import type { Migration, MigrationCheck } from '#cli/types/configurations/postgres.ts';

import {
    MIGRATION_RULES,
    MISSING_VERSION_MESSAGE,
    MIGRATION_ORDER_EXPLANATIONS,
} from '#cli/config/configurations/postgres/migrations.ts';
import {
    readMigrations,
    listVersionNumbers,
    readCommittedMigrations,
    compareMigrationVersions,
} from '#cli/configurations/database/postgres/checks/migrations.ts';

function listVersionFindings(migrations: Migration[]): CheckFinding[] {
    const findings: CheckFinding[] = [];
    const seen = new Map<string, string>();
    for (const migration of migrations) {
        if (migration.version === '')
            findings.push({
                file: migration.path,
                line: 1,
                rule: MIGRATION_RULES.version,
                message: MISSING_VERSION_MESSAGE,
            });
        const identity = listVersionNumbers(migration.version).join('.');
        const earlier = seen.get(identity);
        if (earlier !== undefined && migration.version !== '')
            findings.push({
                file: migration.path,
                line: 1,
                rule: MIGRATION_RULES.duplicateVersion,
                message: `${earlier} already has the version ${migration.version}.`,
            });
        seen.set(identity, migration.name);
    }
    return findings;
}

async function checkMigrationOrder(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const { migrations, findings: syntax } = await readMigrations(session, planned);
    if (syntax.length > 0) return syntax;
    const findings = listVersionFindings(migrations);
    const texts = await readCommittedMigrations(session, planned);
    const committed = migrations.filter((migration) => texts.has(migration.path));
    const newest = committed.at(-1);
    if (newest === undefined) return findings;
    const late = migrations.filter(
        (migration) =>
            migration.version !== '' &&
            newest.version !== '' &&
            compareMigrationVersions(listVersionNumbers(migration.version), listVersionNumbers(newest.version)) < 0 &&
            !texts.has(migration.path),
    );
    return [
        ...findings,
        ...late.map((migration) => ({
            file: migration.path,
            line: 1,
            rule: MIGRATION_RULES.order,
            message: `A new migration sorts before ${newest.name}, which is already committed.`,
        })),
    ];
}

export const POSTGRES_MIGRATION_ORDER_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/migration-order': { check: checkMigrationOrder, explanations: MIGRATION_ORDER_EXPLANATIONS },
};
