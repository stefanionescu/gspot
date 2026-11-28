import type { TextRange } from '#cli/types/system.ts';
import { escapeRegExp } from '#cli/system/patterns.ts';
import type { Finding } from '#cli/types/engine/run.ts';
import { maskSqlText, findClosingBracket } from '#cli/parsers/code/sql.ts';
import type { CopiedBodies, RowsFromClause, SqlfluffSource } from '#cli/types/configurations/language.ts';

import {
    ROWS_FROM,
    LATERAL_WORD,
    ROWS_FROM_RULES,
    ROWS_FROM_ALIAS,
    STATEMENT_ALIAS,
    KEYWORD_CALL_END,
    SQLFLUFF_SPACE_RULE,
    OPENING_BRACKET_NEXT,
    SQLFLUFF_SPACING_RULES,
    SQLFLUFF_SUBQUERY_RULE,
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
Keep a finding of the copy of function bodies unless the copy causes it: LT01 on a run of spaces that holds source text
that the copy leaves blank, such as the target of an INTO in the middle of a query.
*/
export function keepsCopyFinding(finding: Finding, lines: readonly string[], bodies: CopiedBodies): boolean {
    const { rule = '', line = 1, column = 1 } = finding;
    if (rule !== SQLFLUFF_SPACE_RULE) return true;
    const run = findSpaceRun(lines[line - 1] ?? '', column - 1);
    const lineStart = bodies.starts[line - 1] ?? 0;
    return !bodies.gaps.some(({ start, end }) => start < lineStart + run.end && end > lineStart + run.start);
}
