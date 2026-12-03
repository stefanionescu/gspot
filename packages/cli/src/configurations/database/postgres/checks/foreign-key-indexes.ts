import type { Session } from '#cli/types/tools.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { FOREIGN_KEY_INDEX_RULE } from '#cli/config/configurations/postgres/schema.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { FOREIGN_KEY_INDEX_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';

async function checkForeignKeyIndexes(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = await readParsedMigrations(session, planned);
    const schema = buildDatabaseSchema(migrations);
    // Postgres finds the child rows of a parent row with an equality on every column of the foreign key. An index serves
    // that lookup when it starts with those columns, in any order. A unique index made only of key columns finds at
    // most one row. The equality also proves a predicate that only requires key columns to be not null.
    return schema.foreignKeys
        .filter((key) => {
            const columns = new Set(key.columns);
            return (
                schema.indexed
                    .get(key.table)
                    ?.some(
                        (index) =>
                            columns.isSupersetOf(new Set(index.notNull)) &&
                            (new Set(index.columns.slice(0, columns.size)).isSupersetOf(columns) ||
                                (index.unique && columns.isSupersetOf(new Set(index.columns)))),
                    ) !== true
            );
        })
        .map((key) => {
            const fingerprint = `${key.table}.${key.name}`;
            return {
                file: key.path,
                ...getPosition(key.text, key.offset),
                rule: FOREIGN_KEY_INDEX_RULE,
                fingerprint,
                message: `${fingerprint} (${key.columns.join(', ')}) is a foreign key, but no index starts with these columns and no primary or unique key uses only these columns.`,
            };
        });
}

export const FOREIGN_KEY_INDEXES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/foreign-key-indexes': {
        check: checkForeignKeyIndexes,
        explanations: FOREIGN_KEY_INDEX_EXPLANATIONS,
        fingerprints: true,
    },
};
