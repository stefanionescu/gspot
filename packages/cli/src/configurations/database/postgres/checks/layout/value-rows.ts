import { LIST_COMMA } from '#cli/config/parsers/code.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import { maskSqlTokens, findNodeFields } from '#cli/parsers/code/sql.ts';
import type { LayoutFormat, InsertedRows } from '#cli/types/configurations/postgres.ts';
import { getLineIndent } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';

import {
    TOKEN_COVER,
    VALUES_WORD,
    VALUES_LAYOUT_MESSAGE,
    STATEMENT_LAYOUT_RULES,
} from '#cli/config/configurations/postgres/layout.ts';
import {
    canLayOut,
    splitEntries,
    maskNestedText,
    listTopParentheses,
} from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';

/**
List the brackets of the rows after VALUES: those with only a comma and white space between neighbors.
*/
function listRowBrackets(covered: string, at: number): Array<[number, number]> {
    const pairs = listTopParentheses(covered).filter(([open]) => open > at);
    return pairs.filter(([open], index) => {
        const previous = pairs[index - 1];
        return previous === undefined || LIST_COMMA.test(covered.slice(previous[1] + 1, open));
    });
}

/**
Parse the rows of VALUES in an INSERT. An INSERT whose rows do not match the rows of its parse tree has none.
*/
function parseInsertedRows(source: string, statement: SqlStatement): InsertedRows | undefined {
    const select =
        statement.kind === 'InsertStmt' ? findNodeFields(statement.fields.selectStmt, 'SelectStmt') : undefined;
    const count = select?.valuesLists?.length ?? 0;
    const at = maskNestedText(source).search(VALUES_WORD);
    const covered = maskSqlTokens(source, TOKEN_COVER);
    // An INSERT without VALUES finds no rows, and rows that the parse tree counts otherwise leave the INSERT alone.
    const rows = at === -1 ? [] : listRowBrackets(covered, at);
    const last = rows.at(-1);
    if (rows.length !== count || last === undefined) return undefined;
    return { at, end: last[1] + 1, rows: rows.map(([open, close]) => splitEntries(source, covered, open, close)) };
}

/**
Build the VALUES of an INSERT on its own line. One row stays beside VALUES, and several rows take a line each, flush
left. A row that does not fit the print width puts each value on its own line, one step deeper.
*/
function buildValueRows(text: string, statement: SqlStatement, inserted: InsertedRows, format: LayoutFormat): string {
    const source = text.slice(statement.start, statement.end);
    const indent = getLineIndent(text, statement.start);
    const lineEnd = text.indexOf('\n', statement.start + inserted.end);
    const rest = text.slice(statement.start + inserted.end, lineEnd === -1 ? text.length : lineEnd);
    const isSingle = inserted.rows.length === 1;
    const rows = inserted.rows.map((values, index) => {
        const texts = values.map(({ start, end }) => source.slice(start, end));
        const joined = `(${texts.join(', ')})`;
        const valueLines = texts.map((value) => `${indent}${format.unit}${value}`);
        const broken = `(\n${valueLines.join(',\n')}\n${indent})`;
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
    const inserted = parseInsertedRows(source, statement);
    if (inserted === undefined || !canLayOut(source.slice(inserted.at, inserted.end))) return [];
    const isSpread = inserted.rows.some((values) =>
        values.some(({ start, end }) => source.slice(start, end).includes('\n')),
    );
    const start = statement.start + source.slice(0, inserted.at).trimEnd().length;
    const range = { start, end: statement.start + inserted.end };
    const form = buildValueRows(text, statement, inserted, format);
    if (isSpread || form === text.slice(range.start, range.end)) return [];
    return [{ rule: STATEMENT_LAYOUT_RULES.values, message: VALUES_LAYOUT_MESSAGE, range, form }];
}
