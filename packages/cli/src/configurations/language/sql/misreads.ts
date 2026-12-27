import type { Finding } from '#cli/types/engine.ts';
import type { TextRange } from '#cli/types/system.ts';
import type { PlacedQuery } from '#cli/types/parsers.ts';
import { REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import { listSqlTokens, findClosingBracket } from '#cli/parsers/code/sql.ts';
import { replaceRanges, listLineStarts } from '#cli/system/text/positions.ts';

import type {
    CopiedBodies,
    RowsFromClause,
    SqlfluffSource,
    SqlfluffFindingPlace,
} from '#cli/types/configurations/language.ts';
import {
    JOIN_LEAD,
    QUALIFIER,
    ROWS_FROM,
    COLUMN_END,
    COLUMN_ALIAS,
    LATERAL_WORD,
    ROWS_FROM_ALIAS,
    SELECT_LIST_END,
    KEYWORD_CALL_END,
    POSITIONAL_INSERT,
    SELECT_LIST_START,
    SQLFLUFF_JOIN_RULE,
    SQLFLUFF_TYPE_RULE,
    SQLFLUFF_ALIAS_RULE,
    SQLFLUFF_NAME_RULES,
    SQLFLUFF_PARSE_RULE,
    SQLFLUFF_SPACE_RULE,
    SQLFLUFF_OFFSET_RULE,
    OPENING_BRACKET_NEXT,
    SQLFLUFF_COLUMN_RULES,
    POSITIONAL_SET_BRANCH,
    ROWS_FROM_TABLE_RULES,
    SQLFLUFF_SELECT_RULES,
    SQLFLUFF_TARGETS_RULE,
    SQLFLUFF_SPACING_RULES,
    SQLFLUFF_SUBQUERY_RULE,
    SQLFLUFF_REFERENCE_RULE,
} from '#cli/config/configurations/sql.ts';

/**
Tell whether a LATERAL subquery reads a table, subquery, or function that its statement names before it: the subquery
qualifies a name with an alias or a table that stands before LATERAL. SQLFluff misses such a reference inside a nested
CTE, and a CTE cannot stand in for a subquery that reads the row before it.
*/
function isCorrelatedLateral({ masked }: SqlfluffSource, offset: number): boolean {
    const open = masked.indexOf('(', offset);
    const close = open === -1 ? -1 : findClosingBracket(masked, open);
    if (!LATERAL_WORD.test(masked.slice(offset)) || close === -1) return false;
    const before = masked.slice(masked.lastIndexOf(';', offset) + 1, offset);
    return masked
        .slice(open, close + 1)
        .matchAll(QUALIFIER)
        .some(([, name = '']) => {
            const escapedName = name.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
            return new RegExp(String.raw`(?<!\w)${escapedName}(?![\w.(])`, 'iu').test(before);
        });
}

function listRowsFromClauses({ masked }: SqlfluffSource): RowsFromClause[] {
    return masked
        .matchAll(ROWS_FROM)
        .flatMap((match) => {
            const close = findClosingBracket(masked, match.index + match[0].length - 1);
            if (close === -1) return [];
            const [, alias = ''] = ROWS_FROM_ALIAS.exec(masked.slice(close + 1)) ?? [];
            const end = masked.indexOf(';', close);
            const statement = {
                start: masked.lastIndexOf(';', match.index) + 1,
                end: end === -1 ? masked.length : end,
            };
            return [{ start: match.index, close, alias: alias.toLowerCase(), statement }];
        })
        .toArray();
}

/**
Get the text of a statement before an offset that stands at the bracket depth of that offset: from the bracket that
holds the offset, or from the start of the statement, with the brackets that close before the offset blank.
*/
function getLevelBefore(masked: string, offset: number): string {
    const statement = masked.slice(masked.lastIndexOf(';', offset - 1) + 1, offset);
    const characters = statement.split('');
    const opens: number[] = [];
    for (const [index, character] of statement.split('').entries()) {
        if (character === '(') opens.push(index);
        else if (character === ')') characters.fill(' ', opens.pop() ?? index, index + 1);
    }
    return characters.slice((opens.at(-1) ?? -1) + 1).join('');
}

/**
Tell whether an offset stands in a select list that takes its column names from elsewhere: a branch after UNION,
INTERSECT, or EXCEPT takes the names of the first branch, and the SELECT of an INSERT fills the columns of its table by
position.
*/
function isPositionalSelect({ masked }: SqlfluffSource, offset: number): boolean {
    const level = getLevelBefore(masked, offset);
    const select = level.matchAll(SELECT_LIST_START).toArray().at(-1);
    if (select === undefined) return false;
    const lead = level.slice(0, select.index);
    return POSITIONAL_SET_BRANCH.test(lead) || POSITIONAL_INSERT.test(lead);
}

/**
Split a range of masked SQL into the parts that stand outside brackets. A part keeps the bracket that opens the nested
text after it, because SQLFluff reports a nested query on its bracket.
*/
function listTopRanges(masked: string, range: TextRange): TextRange[] {
    const ranges: TextRange[] = [];
    let depth = 0;
    let start = range.start;
    for (let at = range.start; at < range.end; at += 1) {
        if (masked[at] === '(' && depth++ === 0) ranges.push({ start, end: at + 1 });
        else if (masked[at] === ')' && --depth === 0) start = at + 1;
    }
    ranges.push({ start, end: range.end });
    return ranges;
}

function findTopWord(masked: string, pattern: RegExp, from: number): number | undefined {
    const ranges = listTopRanges(masked, { start: from, end: masked.length });
    const match = masked
        .slice(from)
        .matchAll(pattern)
        .find(({ index }) => ranges.some(({ start, end }) => from + index >= start && from + index < end));
    return match === undefined ? undefined : from + match.index;
}

const MISREADS: ReadonlyArray<(place: SqlfluffFindingPlace) => boolean> = [
    ({ rule, source, offset }) => SQLFLUFF_COLUMN_RULES.has(rule) && source.nonColumns.has(offset),
    ({ rule, source, offset }) => rule === SQLFLUFF_REFERENCE_RULE && source.qualifiers.has(offset),
    ({ rule, source, offset }) => rule === SQLFLUFF_PARSE_RULE && source.syntax.has(offset),
    ({ rule, source, offset }) => rule === SQLFLUFF_OFFSET_RULE && source.planning.has(offset),
    // SQLFluff reads `ANY (`, `EXISTS (`, and the other keywords before a bracket as function calls. sql/keywords
    // checks the space before the bracket.
    ({ rule, lineText, column }) =>
        SQLFLUFF_SPACING_RULES.has(rule) &&
        KEYWORD_CALL_END.test(lineText.slice(0, column - 1)) &&
        OPENING_BRACKET_NEXT.test(lineText.slice(column - 1)),
    ({ rule, source, offset }) => rule === SQLFLUFF_SUBQUERY_RULE && isCorrelatedLateral(source, offset),
    ({ rule, source, offset }) => rule === SQLFLUFF_TYPE_RULE && source.masked[offset - 1] === '.',
    ({ rule, source, offset }) => SQLFLUFF_NAME_RULES.has(rule) && isPositionalSelect(source, offset),
    // SQLFluff misses the alias of some columns, such as one with IS DISTINCT FROM after a window function.
    ({ rule, source, offset }) =>
        rule === SQLFLUFF_ALIAS_RULE &&
        COLUMN_ALIAS.test(
            source.masked.slice(offset, findTopWord(source.masked, COLUMN_END, offset) ?? source.masked.length),
        ),
    // SQLFluff reads the ROWS of ROWS FROM as a table that nothing joins or reads, fails to parse the clause, sees a
    // join without a condition, and finds no table for the alias of the clause.
    ({ rule, source, offset }) =>
        ROWS_FROM_TABLE_RULES.has(rule) && listRowsFromClauses(source).some(({ start }) => offset === start),
    ({ rule, source, offset }) =>
        rule === SQLFLUFF_PARSE_RULE &&
        listRowsFromClauses(source).some(({ start, close }) => offset >= start && offset <= close),
    ({ rule, source, offset }) =>
        rule === SQLFLUFF_JOIN_RULE &&
        listRowsFromClauses(source).some(({ start }) => JOIN_LEAD.test(source.masked.slice(offset, start))),
    ({ rule, source, offset }) =>
        rule === SQLFLUFF_REFERENCE_RULE &&
        listRowsFromClauses(source).some(
            ({ alias, statement }) =>
                offset >= statement.start &&
                offset < statement.end &&
                source.masked.slice(offset).toLowerCase().startsWith(`${alias}.`),
        ),
];

const COPY_MISREADS: ReadonlyArray<(rule: string, offset: number, run: TextRange, bodies: CopiedBodies) => boolean> = [
    (rule, _offset, run, { gaps }) =>
        rule === SQLFLUFF_SPACE_RULE && gaps.some(({ start, end }) => start < run.end && end > run.start),
    (rule, offset, _run, { selects }) =>
        SQLFLUFF_SELECT_RULES.has(rule) && selects.some(({ start, end }) => offset >= start && offset < end),
    // The arguments of one PL/pgSQL statement share a line and a SELECT that the copy wrote.
    (rule, offset, _run, { expressions }) =>
        rule === SQLFLUFF_TARGETS_RULE && expressions.some(({ start, end }) => offset >= start && offset < end),
];

export function buildSqlfluffSource(text: string): SqlfluffSource {
    const lines = text.split('\n');
    const masked = replaceRanges(text, ' '.repeat(text.length), listSqlTokens(text).toArray());
    return {
        lines,
        starts: listLineStarts(text),
        nonColumns: new Set(),
        qualifiers: new Set(),
        syntax: new Set(),
        planning: new Set(),
        masked,
    };
}

/**
Tell whether a finding of SQLFluff stays: it goes when it misreads valid Postgres. The source is the text that SQLFluff
read: the file, or the copy of its function bodies.
*/
export function isSqlfluffFindingKept(finding: Finding, source: SqlfluffSource): boolean {
    const { rule = '', line = 1, column = 1 } = finding;
    const offset = (source.starts[line - 1] ?? 0) + column - 1;
    const place = { rule, lineText: source.lines[line - 1] ?? '', column, offset, source };
    return !MISREADS.some((misread) => misread(place));
}

/**
List the parts of the top select list of a query that fills variables, outside its brackets, at their file offsets.
The list runs from SELECT to the first FROM outside brackets, or to the end of the query.
*/
export function listSelectRanges(query: PlacedQuery): TextRange[] {
    const masked = replaceRanges(query.text, ' '.repeat(query.text.length), listSqlTokens(query.text).toArray());
    const select = findTopWord(masked, SELECT_LIST_START, 0);
    if (!query.fills || select === undefined) return [];
    const start = select + 'select'.length;
    const end = findTopWord(masked, SELECT_LIST_END, start) ?? masked.length;
    return listTopRanges(masked, { start, end }).map((range) => ({
        start: query.start + range.start,
        end: query.start + range.end,
    }));
}

/**
Tell whether a finding of the copy of function bodies stays: it goes when the copy causes it:
- a finding in the text that the copy blanks in front of a body on its line;
- LT01 on a run of spaces that holds source text that the copy leaves blank, such as an INTO target mid-query;
- AM04, AL03, or AL08 in the top select list of a query that fills variables or the function result by position.
*/
export function isCopyFindingKept(finding: Finding, lines: readonly string[], bodies: CopiedBodies): boolean {
    const { rule = '', line = 1, column = 1 } = finding;
    const text = lines[line - 1] ?? '';
    if (text.slice(0, column).trim() === '') return false;
    const lineStart = bodies.starts[line - 1] ?? 0;
    // The run of spaces around the column, as offsets in the copy.
    const before = text.slice(0, column - 1);
    const after = text.slice(column - 1);
    const run = { start: lineStart + before.trimEnd().length, end: lineStart + text.length - after.trimStart().length };
    return !COPY_MISREADS.some((misread) => misread(rule, lineStart + column - 1, run, bodies));
}
