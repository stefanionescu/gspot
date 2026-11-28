import type { Session } from '#cli/types/tools.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { canLayOut } from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';
import type { Migration, LayoutEdit, LayoutFormat } from '#cli/types/configurations/database.ts';
import { listValuesEdits } from '#cli/configurations/database/postgres/checks/layout/value-rows.ts';
import { listCheckEdits } from '#cli/configurations/database/postgres/checks/layout/check-constraints.ts';
import { STATEMENT_LAYOUT_EXPLANATIONS } from '#cli/configurations/database/postgres/checks/layout/explanations.ts';

import {
    listClauseEdits,
    splitGrantTargets,
} from '#cli/configurations/database/postgres/checks/layout/clause-lines.ts';
import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    isFixAllowed,
    applyLayoutEdits,
    readLayoutFormat,
    rewriteMigration,
} from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';

/**
List the edits that split a grant on several objects. They run before the other edits, which lay out each grant.
*/
function listSplitEdits(migration: Migration): LayoutEdit[] {
    return migration.statements
        .filter(({ start, end }) => canLayOut(migration.text.slice(start, end)))
        .flatMap((statement) => splitGrantTargets(migration.text, statement));
}

/**
List the edits that lay out the statements of a migration. A statement that holds a comment, or a string that spans
lines, keeps the layout of its clauses, and a CHECK keeps its own layout on the same terms.
*/
function listLayoutEdits(migration: Migration, format: LayoutFormat): LayoutEdit[] {
    const { text } = migration;
    return migration.statements.flatMap((statement) => [
        ...(canLayOut(text.slice(statement.start, statement.end)) ? listClauseEdits(text, statement, format) : []),
        ...listCheckEdits(text, statement, format),
        ...listValuesEdits(text, statement, format),
    ]);
}

async function checkStatementLayout(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const format = readLayoutFormat(planned);
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    return migrations.flatMap((migration) =>
        [...listSplitEdits(migration), ...listLayoutEdits(migration, format)].map(({ range, rule, message }) => ({
            file: migration.path,
            ...getPosition(migration.text, range.start),
            rule,
            message,
            fixable: true,
        })),
    );
}

/**
Split the grants on several objects, then lay out each statement. An edit is left out in a migration where an ignore
record accepts its rule.
*/
async function fixStatementLayout(session: CheckSession, planned: PlannedCheck): Promise<string[]> {
    const format = readLayoutFormat(planned);
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    const passes = [listSplitEdits, (migration: Migration) => listLayoutEdits(migration, format)];
    const written = await Promise.all(
        migrations.map(async (migration) => {
            let isChanged = false;
            for (const listEdits of passes) {
                const isWritten = await rewriteMigration(
                    session,
                    migration,
                    (read) =>
                        applyLayoutEdits(
                            read.text,
                            listEdits(read).filter(({ rule }) => isFixAllowed(session, planned, read.path, rule)),
                        ),
                    'same',
                );
                isChanged ||= isWritten;
            }
            return isChanged ? [migration.path] : [];
        }),
    );
    return written.flat();
}

export const POSTGRES_STATEMENT_LAYOUT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/statement-layout': {
        check: checkStatementLayout,
        fix: fixStatementLayout,
        explanations: STATEMENT_LAYOUT_EXPLANATIONS,
    },
};
