import type { Session } from '#cli/types/tools.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import {
    FOREIGN_KEY_INDEX_RULE,
    FOREIGN_KEY_FINGERPRINT,
    FOREIGN_KEY_INDEX_EXPLANATIONS,
} from '#cli/config/configurations/postgres/schema.ts';

async function checkForeignKeyIndexes(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = await readParsedMigrations(session, planned);
    const schema = buildDatabaseSchema(migrations);
    // Postgres finds the child rows of a parent row with an equality on every column of the foreign key. An index serves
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
            const message = `${fingerprint} is a foreign key, but no index starts with these columns and no primary or unique key uses only these columns.`;
            return {
                file: key.migration.path,
                ...getPosition(key.migration.text, key.statement.start),
                rule: FOREIGN_KEY_INDEX_RULE,
                message,
                fingerprint,
            };
        });
}

export const FOREIGN_KEY_INDEXES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/foreign-key-indexes': {
        check: checkForeignKeyIndexes,
        explanations: FOREIGN_KEY_INDEX_EXPLANATIONS,
        fingerprint: FOREIGN_KEY_FINGERPRINT,
    },
};
