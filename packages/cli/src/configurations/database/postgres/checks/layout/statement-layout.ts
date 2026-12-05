import { listSqlTokens } from '#cli/parsers/code/sql.ts';
import type { CheckCode } from '#cli/types/engine/run.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import { canLayOut } from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';
import { listValuesEdits } from '#cli/configurations/database/postgres/checks/layout/value-rows.ts';
import { listCheckEdits } from '#cli/configurations/database/postgres/checks/layout/check-constraints.ts';
import type { Migration, LayoutFormat, PostgresLayoutFinding } from '#cli/types/configurations/postgres.ts';
import { STATEMENT_LAYOUT_EXPLANATIONS } from '#cli/configurations/database/postgres/checks/layout/explanations.ts';

import {
    listClauseEdits,
    splitGrantTargets,
} from '#cli/configurations/database/postgres/checks/layout/clause-lines.ts';
import {
    fixLayoutEdits,
    getLayoutFormat,
    reportLayoutEdits,
} from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import {
    COMMENT_TOKENS,
    STATEMENT_CLAUSES,
    STATEMENT_LAYOUT_RULES,
    STATEMENT_COMMENT_MESSAGE,
} from '#cli/config/configurations/postgres/layout.ts';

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

/**
Report each comment inside a trigger, a policy, or a grant, which keeps the statement out of the layout fix. A
statement with a string that spans lines stays out of the fix without its comments too, so it draws no finding.
*/
function listCommentFindings(migration: Migration): PostgresLayoutFinding[] {
    return migration.statements.flatMap((statement) => {
        if (STATEMENT_CLAUSES[statement.kind] === undefined && statement.kind !== 'GrantStmt') return [];
        const source = migration.text.slice(statement.start, statement.end);
        const tokens = listSqlTokens(source).toArray();
        const isSpread = tokens.some(
            ({ kind, start, end }) => !COMMENT_TOKENS.has(kind) && source.slice(start, end).includes('\n'),
        );
        if (isSpread) return [];
        return tokens
            .filter(({ kind }) => COMMENT_TOKENS.has(kind))
            .map(({ start, end }) => ({
                rule: STATEMENT_LAYOUT_RULES.comment,
                message: STATEMENT_COMMENT_MESSAGE,
                range: { start: statement.start + start, end: statement.start + end },
            }));
    });
}

export const POSTGRES_STATEMENT_LAYOUT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/statement-layout': {
        check: (session, planned) =>
            reportLayoutEdits(session, planned, (migration) => [
                ...listSplitEdits(migration),
                ...listLayoutEdits(migration, getLayoutFormat(planned)),
                ...listCommentFindings(migration),
            ]),
        // The split runs first, and the second pass lays out each grant that it writes.
        fix: (session, planned) =>
            fixLayoutEdits(
                session,
                planned,
                [listSplitEdits, (migration) => listLayoutEdits(migration, getLayoutFormat(planned))],
                'same',
            ),
        explanations: STATEMENT_LAYOUT_EXPLANATIONS,
    },
};
