import { getPosition } from '#cli/system/text/positions.ts';
import type { SqlStatement } from '#cli/types/parsers/sql.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { MigrationCheck } from '#cli/types/configurations/postgres/schema.ts';
import type { PlannedCheck, CheckFinding, CheckSession } from '#cli/types/engine.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import {
    getForwardText,
    readParsedMigrations,
    listUnfrozenMigrations,
    readCommittedMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    FROZEN_RULE,
    DRIFT_GUARD_RULE,
    DRIFT_GUARD_MESSAGE,
    FROZEN_EDIT_MESSAGE,
    REPLACEMENT_DRIFT_MESSAGE,
    DELETED_MIGRATION_MESSAGE,
    EDITED_MIGRATION_EXPLANATIONS,
} from '#cli/config/configurations/postgres/migrations.ts';

function hasDriftGuard(statement: SqlStatement): boolean {
    if (statement.kind === 'IndexStmt')
        return statement.fields.if_not_exists === true && statement.fields.concurrent !== true;
    if (statement.kind === 'AlterTableStmt')
        return listNodeFields(statement.fields.cmds, 'AlterTableCmd').some(
            (command) => command.subtype === 'AT_AddColumn' && command.missing_ok === true,
        );
    return 'if_not_exists' in statement.fields && statement.fields.if_not_exists;
}

async function checkEditedMigrations(session: CheckSession, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = await readParsedMigrations(session, planned);
    // Two migrations with the same text share their parsed statements, so the key of a replacement holds its migration
    // path.
    const replacements = new Set(
        buildDatabaseSchema(migrations, session.cache).newReplacements.map(
            ({ migration, statement }) => `${migration.path}:${statement.start}`,
        ),
    );
    const guards = listUnfrozenMigrations(migrations, planned).flatMap((migration) =>
        migration.statements.flatMap((statement) => {
            const isReplacement = replacements.has(`${migration.path}:${statement.start}`);
            if (!isReplacement && !hasDriftGuard(statement)) return [];
            return [
                {
                    file: migration.path,
                    ...getPosition(migration.text, statement.start),
                    rule: DRIFT_GUARD_RULE,
                    message: isReplacement ? REPLACEMENT_DRIFT_MESSAGE : DRIFT_GUARD_MESSAGE,
                    help: EDITED_MIGRATION_EXPLANATIONS[DRIFT_GUARD_RULE].fix,
                },
            ];
        }),
    );
    const texts = await readCommittedMigrations(session, planned);
    const edited = migrations.flatMap((migration): CheckFinding[] => {
        const committed = texts.get(migration.path);
        if (committed === undefined || getForwardText(committed) === migration.text) return [];
        return [
            {
                file: migration.path,
                line: 1,
                rule: FROZEN_RULE,
                message: FROZEN_EDIT_MESSAGE,
                help: EDITED_MIGRATION_EXPLANATIONS[FROZEN_RULE].fix,
            },
        ];
    });
    // The planned files leave out a file over the size limit, a file that is not UTF-8, and a file under a path
    // ignore, so a deletion compares with every file of the repository. At commit, only a staged deletion counts.
    const files = session.selection?.content === 'index' ? session.repository.index : session.repository.files;
    const tracked = new Set(files.map(({ path }) => path));
    const deleted = texts
        .keys()
        .filter((path) => !tracked.has(path))
        .map((path) => ({
            file: path,
            rule: FROZEN_RULE,
            message: DELETED_MIGRATION_MESSAGE,
            help: EDITED_MIGRATION_EXPLANATIONS[FROZEN_RULE].fix,
        }))
        .toArray();
    return [...edited, ...deleted, ...guards];
}

export const POSTGRES_EDITED_MIGRATIONS_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/edited-migrations': { check: checkEditedMigrations, explanations: EDITED_MIGRATION_EXPLANATIONS },
};
