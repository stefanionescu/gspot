import type { TextRange } from '#cli/types/system.ts';
import { escapeRegExp } from '#cli/system/patterns.ts';
import type { Finding } from '#cli/types/engine/run.ts';
import type { PlacedQuery } from '#cli/types/parsers.ts';
import { maskSqlText, findClosingBracket } from '#cli/parsers/code/sql.ts';
import type { CopiedBodies, RowsFromClause, SqlfluffSource } from '#cli/types/configurations/language.ts';

import {
    ROWS_FROM,
    LATERAL_WORD,
    SELECT_LIST_END,
    ROWS_FROM_RULES,
    ROWS_FROM_ALIAS,
    STATEMENT_ALIAS,
    KEYWORD_CALL_END,
    SELECT_LIST_START,
    SQLFLUFF_SPACE_RULE,
    OPENING_BRACKET_NEXT,
    SQLFLUFF_SELECT_RULES,
    SQLFLUFF_SPACING_RULES,
    SQLFLUFF_SUBQUERY_RULE,
    SQLFLUFF_BODY_RULES_OFF,
    SQLFLUFF_REFERENCE_RULE,
} from '#cli/config/configurations/language.ts';

type FindingPlace = {
    rule: string;
    line: string;
    lineNumber: number;
    column: number;
    offset: number;
    source: SqlfluffSource;
};

/**
Tell whether a LATERAL subquery reads a table, subquery, or function that its statement names before it. SQLFluff misses
such a reference inside a nested CTE, and a CTE cannot stand in for a subquery that reads the row before it.
*/
function isCorrelatedLateral({ masked }: SqlfluffSource, offset: number): boolean {
    const open = masked.indexOf('(', offset);
    const close = open === -1 ? -1 : findClosingBracket(masked, open);
    if (!LATERAL_WORD.test(masked.slice(offset)) || close === -1) return false;
    const before = masked.slice(masked.lastIndexOf(';', offset) + 1, offset);
    const inner = masked.slice(open, close + 1);
    return before
        .matchAll(STATEMENT_ALIAS)
        .some(([, alias = '']) => new RegExp(String.raw`(?<![\w.])${escapeRegExp(alias)}\.`, 'iu').test(inner));
}

function findLineNumber({ starts }: SqlfluffSource, offset: number): number {
    return starts.findLastIndex((start) => start <= offset) + 1;
}

function listRowsFromClauses(source: SqlfluffSource): RowsFromClause[] {
    const { masked } = source;
    return masked
        .matchAll(ROWS_FROM)
        .flatMap((match) => {
            const open = match.index + match[0].length - 1;
            const close = findClosingBracket(masked, open);
            if (close === -1) return [];
            const [, alias = ''] = ROWS_FROM_ALIAS.exec(masked.slice(close + 1)) ?? [];
            const end = masked.indexOf(';', close);
            return [
                {
                    firstLine: findLineNumber(source, match.index),
                    lastLine: findLineNumber(source, close),
                    alias: alias.toLowerCase(),
                    statement: {
                        start: masked.lastIndexOf(';', match.index) + 1,
                        end: end === -1 ? masked.length : end,
                    },
                },
            ];
        })
        .toArray();
}

const MISREADS: ReadonlyArray<(place: FindingPlace) => boolean> = [
    // `ANY (`, `EXISTS (`, and the other keywords keep a space before their bracket, as a keyword does.
    ({ rule, line, column }) =>
        SQLFLUFF_SPACING_RULES.has(rule) &&
        KEYWORD_CALL_END.test(line.slice(0, column - 1)) &&
        OPENING_BRACKET_NEXT.test(line.slice(column - 1)),
    ({ rule, source, offset }) => rule === SQLFLUFF_SUBQUERY_RULE && isCorrelatedLateral(source, offset),
    ({ rule, source, lineNumber }) =>
        ROWS_FROM_RULES.has(rule) &&
        listRowsFromClauses(source).some(
            ({ firstLine, lastLine }) => lineNumber >= firstLine && lineNumber <= lastLine,
        ),
    ({ rule, source, offset }) =>
        rule === SQLFLUFF_REFERENCE_RULE &&
        listRowsFromClauses(source).some(
            ({ alias, statement }) =>
                offset >= statement.start &&
                offset < statement.end &&
                source.masked.slice(offset).toLowerCase().startsWith(`${alias}.`),
        ),
];

/**
Find the run of spaces of a line around a column: the offsets in the line where it starts and ends.
*/
function findSpaceRun(text: string, index: number): TextRange {
    const before = text.slice(0, index);
    const after = text.slice(index);
    return { start: before.trimEnd().length, end: index + after.length - after.trimStart().length };
}

function isInRanges(ranges: readonly TextRange[], offset: number): boolean {
    return ranges.some(({ start, end }) => offset >= start && offset < end);
}

const COPY_MISREADS: ReadonlyArray<(rule: string, offset: number, run: TextRange, bodies: CopiedBodies) => boolean> = [
    (rule, _offset, run, { gaps }) =>
        rule === SQLFLUFF_SPACE_RULE && gaps.some(({ start, end }) => start < run.end && end > run.start),
    (rule, offset, _run, { selects }) => SQLFLUFF_SELECT_RULES.has(rule) && isInRanges(selects, offset),
];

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
        .find(({ index }) => isInRanges(ranges, from + index));
    return match === undefined ? undefined : from + match.index;
}

export function readSqlfluffSource(text: string): SqlfluffSource {
    const lines = text.split('\n');
    const starts: number[] = [];
    let offset = 0;
    for (const line of lines) {
        starts.push(offset);
        offset += line.length + 1;
    }
    return { lines, starts, masked: maskSqlText(text) };
}

/**
Keep a finding of SQLFluff unless it misreads valid Postgres. The source is the text that SQLFluff read: the file, or
the copy of its function bodies.
*/
export function keepsSqlfluffFinding(finding: Finding, source: SqlfluffSource): boolean {
    const { rule = '', line = 1, column = 1 } = finding;
    const offset = (source.starts[line - 1] ?? 0) + column - 1;
    const place = { rule, line: source.lines[line - 1] ?? '', lineNumber: line, column, offset, source };
    return !MISREADS.some((misread) => misread(place));
}

/**
List the parts of the top select list of a query that fills variables, outside its brackets, at their file offsets.
The list runs from SELECT to the first FROM outside brackets, or to the end of the query.
*/
export function listSelectRanges(query: PlacedQuery): TextRange[] {
    const masked = maskSqlText(query.text);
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
Keep a finding of the copy of function bodies unless its rule is off in bodies, or the copy causes it:
- a finding in the text that the copy blanks in front of a body on its line;
- LT01 on a run of spaces that holds source text that the copy leaves blank, such as an INTO target mid-query;
- AM04, AL03, or AL08 in the top select list of a query that fills variables or the function result by position.
*/
export function keepsCopyFinding(finding: Finding, lines: readonly string[], bodies: CopiedBodies): boolean {
    const { rule = '', line = 1, column = 1 } = finding;
    const text = lines[line - 1] ?? '';
    if (SQLFLUFF_BODY_RULES_OFF.has(rule) || text.slice(0, column).trim() === '') return false;
    const lineStart = bodies.starts[line - 1] ?? 0;
    const { start, end } = findSpaceRun(text, column - 1);
    const run = { start: lineStart + start, end: lineStart + end };
    return !COPY_MISREADS.some((misread) => misread(rule, lineStart + column - 1, run, bodies));
}
