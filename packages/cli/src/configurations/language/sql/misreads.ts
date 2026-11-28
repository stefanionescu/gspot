import type { Finding } from '#cli/types/engine/run.ts';
import { KEYWORD_CALL_END, OPENING_BRACKET_NEXT, SQLFLUFF_SPACING_RULES } from '#cli/config/configurations/language.ts';

type Misread = (finding: Finding, line: string, column: number) => boolean;

const MISREADS: readonly Misread[] = [
    // `ANY (`, `EXISTS (`, and the other keywords keep a space before their bracket, as a keyword does.
    ({ rule = '' }, line, column) =>
        SQLFLUFF_SPACING_RULES.has(rule) &&
        KEYWORD_CALL_END.test(line.slice(0, column - 1)) &&
        OPENING_BRACKET_NEXT.test(line.slice(column - 1)),
];

/**
Keep a finding of SQLFluff unless it misreads valid Postgres. The lines are those of the text that SQLFluff read: the
file, or the copy of its function bodies.
*/
export function keepsSqlfluffFinding(finding: Finding, lines: readonly string[]): boolean {
    const { line = 1, column = 1 } = finding;
    const text = lines[line - 1] ?? '';
    return !MISREADS.some((misread) => misread(finding, text, column));
}
