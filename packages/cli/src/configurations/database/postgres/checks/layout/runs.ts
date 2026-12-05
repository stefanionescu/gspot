import { WHITESPACE_RUN } from '#cli/config/system.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { RUN_GAP } from '#cli/config/configurations/postgres/layout.ts';
import type { LayoutEdit } from '#cli/types/configurations/database.ts';

/**
Measure a statement as one line: its text with each run of whitespace written as one space.
*/
function measureStatement(text: string, statement: SqlStatement): number {
    return text.slice(statement.start, statement.end).replaceAll(WHITESPACE_RUN, ' ').length;
}

/**
List the runs of statements that share a key: neighbors with only a line break between them. A blank line or a comment
ends a run, and a statement without a key belongs to no run.
*/
export function listRuns(
    text: string,
    statements: readonly SqlStatement[],
    selectKey: (statement: SqlStatement) => unknown,
): SqlStatement[][] {
    const runs: SqlStatement[][] = [];
    for (const [index, statement] of statements.entries()) {
        const key = selectKey(statement);
        if (key === undefined) continue;
        const previous = statements[index - 1];
        const run = runs.at(-1);
        const isNeighbor = previous !== undefined && run?.at(-1) === previous && selectKey(previous) === key;
        if (isNeighbor && RUN_GAP.test(text.slice(previous.end, statement.start))) run.push(statement);
        else runs.push([statement]);
    }
    return runs;
}

/**
List each statement of the runs that is shorter than the statement above it.
*/
export function listShorterStatements(text: string, runs: readonly SqlStatement[][]): SqlStatement[] {
    return runs.flatMap((run) =>
        run.filter((statement, index) => {
            const previous = run[index - 1];
            return previous !== undefined && measureStatement(text, statement) < measureStatement(text, previous);
        }),
    );
}

/**
List the edits that sort each run by length, shortest first, under the rule that reports the run. The text between the
members of a run, a semicolon and a line break, stays as it is.
*/
export function listRunEdits(
    text: string,
    runs: readonly SqlStatement[][],
    rule: string,
    message: string,
): LayoutEdit[] {
    return runs.flatMap((run) => {
        const [first, second] = run;
        const last = run.at(-1);
        if (first === undefined || second === undefined || last === undefined) return [];
        const order = run.toSorted((one, other) => measureStatement(text, one) - measureStatement(text, other));
        if (order.every((statement, index) => statement === run[index])) return [];
        const gap = text.slice(first.end, second.start);
        const form = order.map((statement) => text.slice(statement.start, statement.end)).join(gap);
        return [{ rule, message, range: { start: first.start, end: last.end }, form }];
    });
}
