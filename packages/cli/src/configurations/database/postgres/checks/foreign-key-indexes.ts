import type { Session } from '#cli/types/tools.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import type { MigrationCheck } from '#cli/types/configurations/postgres/schema.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import {
    FOREIGN_KEY_INDEX_RULE,
    FOREIGN_KEY_FINGERPRINT,
    FOREIGN_KEY_INDEX_EXPLANATIONS,
} from '#cli/config/configurations/postgres/schema.ts';

async function checkForeignKeyIndexes(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = await readParsedMigrations(session, planned);
    const schema = buildDatabaseSchema(migrations, session.cache);
    // PostgreSQL finds the child rows of a parent row with an equality on every column of the foreign key. An index serves
    // that lookup when it starts with those columns, in any order. A unique index made only of key columns finds at
    // most one row.
    return schema.foreignKeys
        .filter((key) => {
            const columns = new Set(key.columns);
            return (
                schema.indexed
                    .get(key.table)
                    ?.some(
                        (index) =>
                            new Set(index.columns.slice(0, columns.size)).isSupersetOf(columns) ||
                            (index.unique && columns.isSupersetOf(new Set(index.columns))),
                    ) !== true
            );
        })
        .map((key) => {
            const fingerprint = `${key.table}(${key.columns.join(', ')})`;
            const message = `${fingerprint} has no qualifying full index. Start the index with all foreign key columns or use a unique key made only of those columns.`;
            return {
                file: key.migration.path,
                ...getPosition(key.migration.text, key.statement.start),
                rule: FOREIGN_KEY_INDEX_RULE,
                message,
                fingerprint,
            };
        });
}

export const FOREIGN_KEY_INDEXES_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/foreign-key-indexes': {
        check: checkForeignKeyIndexes,
        explanations: FOREIGN_KEY_INDEX_EXPLANATIONS,
        fingerprint: FOREIGN_KEY_FINGERPRINT,
    },
};
