import { escapeRegExp } from '#cli/system/patterns.ts';
import type { Finding } from '#cli/types/engine/run.ts';
import { maskSqlText, findClosingBracket } from '#cli/parsers/code/sql.ts';
import type { SqlfluffSource } from '#cli/types/configurations/language.ts';

import {
    LATERAL_WORD,
    STATEMENT_ALIAS,
    KEYWORD_CALL_END,
    OPENING_BRACKET_NEXT,
    SQLFLUFF_SPACING_RULES,
    SQLFLUFF_SUBQUERY_RULE,
} from '#cli/config/configurations/language.ts';

type FindingPlace = { rule: string; line: string; column: number; offset: number; source: SqlfluffSource };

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

const MISREADS: ReadonlyArray<(place: FindingPlace) => boolean> = [
    // `ANY (`, `EXISTS (`, and the other keywords keep a space before their bracket, as a keyword does.
    ({ rule, line, column }) =>
        SQLFLUFF_SPACING_RULES.has(rule) &&
        KEYWORD_CALL_END.test(line.slice(0, column - 1)) &&
        OPENING_BRACKET_NEXT.test(line.slice(column - 1)),
    ({ rule, source, offset }) => rule === SQLFLUFF_SUBQUERY_RULE && isCorrelatedLateral(source, offset),
];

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
    const place = { rule, line: source.lines[line - 1] ?? '', column, offset, source };
    return !MISREADS.some((misread) => misread(place));
}
