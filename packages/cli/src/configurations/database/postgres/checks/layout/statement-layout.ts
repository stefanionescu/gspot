import type { CheckCode } from '#cli/types/engine/run.ts';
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
    fixLayoutEdits,
    readLayoutFormat,
    reportLayoutEdits,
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

export const POSTGRES_STATEMENT_LAYOUT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/statement-layout': {
        check: (session, planned) =>
            reportLayoutEdits(session, planned, (migration) => [
                ...listSplitEdits(migration),
                ...listLayoutEdits(migration, readLayoutFormat(planned)),
            ]),
        // The split runs first, and the second pass lays out each grant that it writes.
        fix: (session, planned) =>
            fixLayoutEdits(
                session,
                planned,
                [listSplitEdits, (migration) => listLayoutEdits(migration, readLayoutFormat(planned))],
                'same',
            ),
        explanations: STATEMENT_LAYOUT_EXPLANATIONS,
    },
};
