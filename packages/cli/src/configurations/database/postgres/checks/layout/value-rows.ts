import type { TextRange } from '#cli/types/system.ts';
import { findNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import type { LayoutEdit, LayoutFormat } from '#cli/types/configurations/database.ts';
import { readLineIndent } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';

import {
    ROW_GAP,
    VALUES_WORD,
    VALUES_LAYOUT_MESSAGE,
    STATEMENT_LAYOUT_RULES,
} from '#cli/config/configurations/postgres/layout.ts';
import {
    canLayOut,
    splitEntries,
    coverSqlTokens,
    coverNestedText,
    listTopParentheses,
} from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';

// The VALUES of an INSERT, as offsets in its statement: the word VALUES, and the values of each row.
type InsertedRows = { at: number; rows: TextRange[][]; end: number };

/**
List the brackets of the rows after VALUES: those with only a comma and white space between neighbors.
*/
function listRowBrackets(covered: string, at: number): Array<[number, number]> {
    const pairs = listTopParentheses(covered).filter(([open]) => open > at);
    return pairs.filter(([open], index) => {
        const previous = pairs[index - 1];
        return previous === undefined || ROW_GAP.test(covered.slice(previous[1] + 1, open));
    });
}

/**
Read the rows of VALUES in an INSERT. An INSERT whose rows do not match the rows of its parse tree has none.
*/
function readInsertedRows(source: string, statement: SqlStatement): InsertedRows | undefined {
    const select =
        statement.kind === 'InsertStmt' ? findNodeFields(statement.fields.selectStmt, 'SelectStmt') : undefined;
    const count = select?.valuesLists?.length ?? 0;
    const at = coverNestedText(source).search(VALUES_WORD);
    const covered = coverSqlTokens(source);
    // An INSERT without VALUES finds no rows, and rows that the parse tree counts otherwise leave the INSERT alone.
    const rows = at === -1 ? [] : listRowBrackets(covered, at);
    const last = rows.at(-1);
    if (rows.length !== count || last === undefined) return undefined;
    return { at, end: last[1] + 1, rows: rows.map(([open, close]) => splitEntries(source, covered, open, close)) };
}

function writeRow(source: string, values: readonly TextRange[], indent: string, unit: string): string[] {
    const texts = values.map(({ start, end }) => source.slice(start, end));
    const lines = texts.map((value) => `${indent}${unit}${value}`);
    return [`(${texts.join(', ')})`, `(\n${lines.join(',\n')}\n${indent})`];
}

/**
Write the VALUES of an INSERT on its own line. One row stays beside VALUES, and several rows take a line each, flush
left. A row that does not fit the print width puts each value on its own line, one step deeper.
*/
function writeRows(text: string, statement: SqlStatement, inserted: InsertedRows, format: LayoutFormat): string {
    const source = text.slice(statement.start, statement.end);
    const indent = readLineIndent(text, statement.start);
    const lineEnd = text.indexOf('\n', statement.start + inserted.end);
    const rest = text.slice(statement.start + inserted.end, lineEnd === -1 ? text.length : lineEnd);
    const isSingle = inserted.rows.length === 1;
    const rows = inserted.rows.map((values, index) => {
        const [joined = '', broken = ''] = writeRow(source, values, indent, format.unit);
        const lead = isSingle ? 'VALUES ' : '';
        const after = index === inserted.rows.length - 1 ? rest : ',';
        return indent.length + lead.length + joined.length + after.length <= format.width ? joined : broken;
    });
    const separator = `,\n${indent}`;
    return isSingle ? `\n${indent}VALUES ${rows.join('')}` : `\n${indent}VALUES\n${indent}${rows.join(separator)}`;
}

/**
List the edit that lays out the VALUES of an INSERT. An INSERT whose values hold a comment, or a value that spans lines,
keeps its layout.
*/
export function listValuesEdits(text: string, statement: SqlStatement, format: LayoutFormat): LayoutEdit[] {
    const source = text.slice(statement.start, statement.end);
    const inserted = readInsertedRows(source, statement);
    if (inserted === undefined || !canLayOut(source.slice(inserted.at, inserted.end))) return [];
    const isSpread = inserted.rows.some((values) =>
        values.some(({ start, end }) => source.slice(start, end).includes('\n')),
    );
    const start = statement.start + source.slice(0, inserted.at).trimEnd().length;
    const range = { start, end: statement.start + inserted.end };
    const form = writeRows(text, statement, inserted, format);
    if (isSpread || form === text.slice(range.start, range.end)) return [];
    return [{ rule: STATEMENT_LAYOUT_RULES.values, message: VALUES_LAYOUT_MESSAGE, range, form }];
}
