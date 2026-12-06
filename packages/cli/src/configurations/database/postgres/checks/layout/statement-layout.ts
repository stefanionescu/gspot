import type { CheckCode } from '#cli/types/engine.ts';
import { listSqlTokens } from '#cli/parsers/code/sql.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import { COMMENT_TOKENS } from '#cli/config/configurations/postgres/layout.ts';
import { listValuesEdits } from '#cli/configurations/database/postgres/checks/layout/value-rows.ts';
import { listCheckEdits } from '#cli/configurations/database/postgres/checks/layout/check-constraints.ts';
import type { Migration, LayoutFormat, PostgresLayoutFinding } from '#cli/types/configurations/postgres.ts';
import { listTableEdits, listTableFindings } from '#cli/configurations/database/postgres/checks/layout/tables.ts';
import { fixLayoutEdits, reportLayoutEdits } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';

import {
    listClauseEdits,
    splitGrantTargets,
} from '#cli/configurations/database/postgres/checks/layout/clause-lines.ts';
import {
    parseFunctionHeader,
    listFunctionHeaderEdits,
} from '#cli/configurations/database/postgres/checks/layout/function-headers.ts';
import {
    STATEMENT_CLAUSES,
    STATEMENT_LAYOUT_RULES,
    STATEMENT_COMMENT_MESSAGE,
    STATEMENT_LAYOUT_EXPLANATIONS,
} from '#cli/config/configurations/postgres/statement-layout.ts';

/**
List the edits that split a grant on several objects. They run before the other edits, which lay out each grant. A
grant that holds a comment, or a string that spans lines, stays whole.
*/
function listSplitEdits(migration: Migration): LayoutEdit[] {
    return migration.statements
        .filter((statement) => {
            const source = migration.text.slice(statement.start, statement.end);
            return !listSqlTokens(source).some(
                ({ kind, start, end }) => COMMENT_TOKENS.has(kind) || source.slice(start, end).includes('\n'),
            );
        })
        .flatMap((statement) => splitGrantTargets(migration.text, statement));
}

/**
List the edits that lay out the statements of a migration. A statement that holds a comment, or a string that spans
lines, keeps the layout of its clauses, and a CHECK and the header of a function keep their own layout on the same
terms.
*/
function listLayoutEdits(migration: Migration, format: LayoutFormat): LayoutEdit[] {
    const { text } = migration;
    return migration.statements.flatMap((statement) => {
        const source = text.slice(statement.start, statement.end);
        const isRewritable = !listSqlTokens(source).some(
            ({ kind, start, end }) => COMMENT_TOKENS.has(kind) || source.slice(start, end).includes('\n'),
        );
        return [
            ...(isRewritable ? listClauseEdits(text, statement, format) : []),
            ...listFunctionHeaderEdits(migration, statement),
            ...listTableEdits(migration, statement),
            ...listCheckEdits(text, statement, format),
            ...listValuesEdits(text, statement, format),
        ];
    });
}

/**
Report each comment inside a trigger, a policy, a grant, or the header of a function, which keeps the statement out of
the layout fix. A statement with a string that spans lines stays out of the fix without its comments too, so it draws
no finding. The layout keeps the text inside the brackets of a function header and its body as written, so they count
for neither.
*/
function listCommentFindings(migration: Migration): PostgresLayoutFinding[] {
    return migration.statements.flatMap((statement) => {
        const written = migration.text.slice(statement.start, statement.end);
        const header = parseFunctionHeader(migration, statement);
        if (header === undefined && STATEMENT_CLAUSES[statement.kind] === undefined && statement.kind !== 'GrantStmt')
            return [];
        const source = header?.masked ?? written;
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
            reportLayoutEdits(session, planned, (migration, format) => [
                ...listSplitEdits(migration),
                ...listLayoutEdits(migration, format),
                ...listCommentFindings(migration),
                ...listTableFindings(migration),
            ]),
        // The split runs first, and the second pass lays out each grant that it writes.
        fix: (session, planned) => fixLayoutEdits(session, planned, [listSplitEdits, listLayoutEdits], 'same'),
        explanations: STATEMENT_LAYOUT_EXPLANATIONS,
    },
};
