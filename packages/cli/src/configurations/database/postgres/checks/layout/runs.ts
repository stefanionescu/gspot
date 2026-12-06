import { WHITESPACE_RUN } from '#cli/config/system.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import { RUN_GAP } from '#cli/config/configurations/postgres/layout.ts';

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
List each statement of the runs that is shorter than the statement above it, measured as if each stood on one line.
*/
export function listShorterStatements(text: string, runs: readonly SqlStatement[][]): SqlStatement[] {
    return runs.flatMap((run) =>
        run.filter((statement, index) => {
            const previous = run[index - 1];
            return (
                previous !== undefined &&
                text.slice(statement.start, statement.end).replaceAll(WHITESPACE_RUN, ' ').length <
                    text.slice(previous.start, previous.end).replaceAll(WHITESPACE_RUN, ' ').length
            );
        }),
    );
}

/**
List the edits that sort each run by length, shortest first, measured as if each statement stood on one line. The text
between the first two members joins every member.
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
        const order = run.toSorted(
            (one, other) =>
                text.slice(one.start, one.end).replaceAll(WHITESPACE_RUN, ' ').length -
                text.slice(other.start, other.end).replaceAll(WHITESPACE_RUN, ' ').length,
        );
        if (order.every((statement, index) => statement === run[index])) return [];
        const gap = text.slice(first.end, second.start);
        const form = order.map((statement) => text.slice(statement.start, statement.end)).join(gap);
        return [{ rule, message, range: { start: first.start, end: last.end }, form }];
    });
}
