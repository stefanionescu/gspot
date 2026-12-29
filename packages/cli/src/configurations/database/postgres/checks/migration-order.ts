import type { MigrationCheck } from '#cli/types/configurations/postgres/schema.ts';
import type { PlannedCheck, CheckFinding, CheckSession } from '#cli/types/engine.ts';
import { MIGRATION_RULES, MIGRATION_ORDER_EXPLANATIONS } from '#cli/config/configurations/postgres/migrations.ts';

import {
    readMigrations,
    listVersionNumbers,
    readCommittedMigrations,
    compareMigrationVersions,
} from '#cli/configurations/database/postgres/checks/migrations.ts';

async function checkMigrationOrder(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const { migrations, order: findings } = await readMigrations(session, planned);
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
