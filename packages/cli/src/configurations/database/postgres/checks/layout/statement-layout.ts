import type { Session } from '#cli/types/tools.ts';
import { listSqlTokens } from '#cli/parsers/code/sql.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import type { Migration, StatementClauses } from '#cli/types/configurations/database.ts';
import { CLAUSE_WORD, COMMENT_TOKENS, STATEMENT_CLAUSES } from '#cli/config/configurations/postgres/layout.ts';
import { isFixAllowed, rewriteMigration } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import { STATEMENT_LAYOUT_EXPLANATIONS } from '#cli/configurations/database/postgres/checks/layout/explanations.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    coverSqlTokens,
    collapseOutsideParentheses,
} from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';

// A statement that leaves its layout: the clauses it lays out, and its text in that layout.
type MisplacedStatement = { statement: SqlStatement; clauses: StatementClauses; form: string };

/**
List the offsets where the clauses of a statement start after its first line: each word outside brackets and tokens
that starts a clause, unless its group is the group of the clause before it.
*/
function listClauseStarts(source: string, starters: StatementClauses['starters']): number[] {
    const starts: number[] = [];
    let depth = 0;
    let group: string | undefined;
    for (const { index, 0: word } of coverSqlTokens(source).matchAll(CLAUSE_WORD)) {
        if (word === '(') depth += 1;
        else if (word === ')') depth -= 1;
        const next = depth === 0 ? starters[word.toUpperCase()] : undefined;
        if (next !== undefined && next !== group) starts.push(index);
        group = next ?? group;
    }
    return starts;
}

function readLineIndent(text: string, offset: number): string {
    const line = text.slice(text.lastIndexOf('\n', offset - 1) + 1, offset);
    return line.slice(0, line.length - line.trimStart().length);
}

/**
Write a statement with each clause on its own line at the indent of the statement. A statement that holds a comment, or
a string that spans lines, keeps its layout.
*/
function layOutStatement(text: string, statement: SqlStatement, clauses: StatementClauses): string | undefined {
    const source = text.slice(statement.start, statement.end);
    const tokens = listSqlTokens(source).toArray();
    if (tokens.some(({ kind, start, end }) => COMMENT_TOKENS.has(kind) || source.slice(start, end).includes('\n')))
        return undefined;
    const indent = readLineIndent(text, statement.start);
    const starts = [0, ...listClauseStarts(source, clauses.starters), source.length];
    return starts
        .slice(0, -1)
        .map((start, index) => {
            // The lines after the first move by the change in the indent of the first, so the text inside the brackets
            // of the clause keeps its shape.
            const from = readLineIndent(text, statement.start + start);
            return collapseOutsideParentheses(source.slice(start, starts[index + 1]).trim())
                .split('\n')
                .map((line, lineIndex) =>
                    lineIndex > 0 && line.startsWith(from) ? `${indent}${line.slice(from.length)}` : line,
                )
                .join('\n');
        })
        .join(`\n${indent}`);
}

function listMisplacedStatements(migration: Migration): MisplacedStatement[] {
    return migration.statements.flatMap((statement) => {
        const clauses = STATEMENT_CLAUSES[statement.kind];
        const form = clauses === undefined ? undefined : layOutStatement(migration.text, statement, clauses);
        if (clauses === undefined || form === undefined) return [];
        return form === migration.text.slice(statement.start, statement.end) ? [] : [{ statement, clauses, form }];
    });
}

async function checkStatementLayout(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    return migrations.flatMap((migration) =>
        listMisplacedStatements(migration).map(({ statement, clauses }) => ({
            file: migration.path,
            ...getPosition(migration.text, statement.start),
            rule: clauses.rule,
            message: clauses.message,
            fixable: true,
        })),
    );
}

/**
Write each reported statement in its layout, from the last statement up so that the offsets of the statements above
stay true. A statement keeps its layout in a migration where an ignore record accepts its rule.
*/
async function fixStatementLayout(session: CheckSession, planned: PlannedCheck): Promise<string[]> {
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    const edit = (written: Migration): string => {
        let text = written.text;
        const misplaced = listMisplacedStatements(written).filter(({ clauses }) =>
            isFixAllowed(session, planned, written.path, clauses.rule),
        );
        for (const { statement, form } of misplaced.toReversed())
            text = `${text.slice(0, statement.start)}${form}${text.slice(statement.end)}`;
        return text;
    };
    const written = await Promise.all(
        migrations.map(async (migration) =>
            (await rewriteMigration(session, migration, edit, 'same')) ? [migration.path] : [],
        ),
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
