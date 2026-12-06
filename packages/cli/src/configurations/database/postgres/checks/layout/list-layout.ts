import type { RunCache } from '#cli/types/system.ts';
import type { CheckCode } from '#cli/types/engine.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import { listBodyStatements } from '#cli/parsers/code/placed-queries.ts';
import { listSqlTokens, listTextOffsets } from '#cli/parsers/code/sql.ts';
import type { SqlList, Migration, LayoutFormat, WrittenLists } from '#cli/types/configurations/postgres.ts';
import { fixLayoutEdits, reportLayoutEdits } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import { splitEntries, listTopParentheses } from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';

import {
    COMMENT_TOKENS,
    LIST_LAYOUT_RULE,
    LIST_PARENTHESES,
    LIST_JOIN_MESSAGE,
    LIST_LAYOUT_MESSAGE,
    LIST_LAYOUT_EXPLANATIONS,
} from '#cli/config/configurations/postgres/layout.ts';

/**
Find where the parentheses that hold the lists of a statement may start in its text. A WITH query, whose parenthesis
holds no list, stands before the target table of an INSERT, and the statement starts at its WITH. The table then stands
as many bytes into the text as its location lies past the location of the WITH.
*/
function findListsStart(source: string, statement: SqlStatement): number {
    if (statement.kind !== 'InsertStmt' || statement.fields.withClause === undefined) return 0;
    const { relation, withClause } = statement.fields;
    const [start = 0] = listTextOffsets(source, [(relation?.location ?? 0) - (withClause.location ?? 0)]);
    return start;
}

/**
List the lists of a statement that this check lays out: two entries or more, with no comment and no item that spans
lines. An INSERT holds a column list only when it names its columns.
*/
function listStatementLists(text: string, statement: SqlStatement): SqlList[] {
    const choice = LIST_PARENTHESES[statement.kind];
    if (choice === undefined || (statement.kind === 'InsertStmt' && statement.fields.cols === undefined)) return [];
    const source = text.slice(statement.start, statement.end);
    const masked = replaceRanges(source, ' '.repeat(source.length), listSqlTokens(source).toArray());
    const comments = listSqlTokens(source)
        .filter(({ kind }) => COMMENT_TOKENS.has(kind))
        .toArray();
    const from = findListsStart(source, statement);
    const pairs = listTopParentheses(masked).filter(([open]) => open >= from);
    return (choice === 'first' ? pairs.slice(0, 1) : pairs).flatMap(([open, close]) => {
        const entries = splitEntries(source, masked, open, close);
        const hasComment = comments.some(({ start }) => start > open && start < close);
        const isSplit = entries.some(({ start, end }) => source.slice(start, end).includes('\n'));
        if (entries.length <= 1 || hasComment || isSplit) return [];
        const at = statement.start;
        return [
            {
                open: at + open,
                close: at + close,
                entries: entries.map(({ start, end }) => ({ start: at + start, end: at + end })),
            },
        ];
    });
}

function formatList(text: string, list: SqlList, unit: string): string {
    const lineStart = text.lastIndexOf('\n', list.open - 1) + 1;
    const [indent = ''] = /^[ \t]*/u.exec(text.slice(lineStart)) ?? [];
    const entries = list.entries.map(({ start, end }) => `${indent}${unit}${text.slice(start, end)}`);
    return `(\n${entries.join(',\n')}\n${indent})`;
}

/**
Build the lines that hold the lists of a statement with each list in its form: one item per line for a list in
`broken`, joined for the others. It returns those lines and the offset of each joined list in them.
*/
function buildListLines(
    text: string,
    lists: readonly SqlList[],
    broken: ReadonlySet<SqlList>,
    unit: string,
): WrittenLists {
    const [first] = lists;
    const from = text.lastIndexOf('\n', (first?.open ?? 0) - 1) + 1;
    let written = '';
    let at = from;
    const joined = new Map<SqlList, number>();
    for (const list of lists) {
        written += text.slice(at, list.open);
        if (!broken.has(list)) joined.set(list, written.length);
        written += broken.has(list)
            ? formatList(text, list, unit)
            : `(${list.entries.map(({ start, end }) => text.slice(start, end)).join(', ')})`;
        at = list.close + 1;
    }
    const lineEnd = text.indexOf('\n', at);
    return { written: written + text.slice(at, lineEnd === -1 ? text.length : lineEnd), joined };
}

/**
Select the lists of a statement that break, as Prettier does: every list starts joined, then the first joined list on a
line past the print width breaks, until each line of a joined list fits. The choice reads only the items and the text
around the lists, so a fixed statement keeps its forms.
*/
function selectBrokenLists(text: string, lists: readonly SqlList[], format: LayoutFormat): Set<SqlList> {
    const broken = new Set<SqlList>();
    for (;;) {
        const { written, joined } = buildListLines(text, lists, broken, format.unit);
        const long = lists.find((list) => {
            const at = joined.get(list);
            if (at === undefined) return false;
            const lineEnd = written.indexOf('\n', at);
            return (lineEnd === -1 ? written.length : lineEnd) - (written.lastIndexOf('\n', at) + 1) > format.width;
        });
        if (long === undefined) return broken;
        broken.add(long);
    }
}

/**
List the lists of a migration that leave their form, with that form. The lists of a statement and of the statements in
its body take their forms together, so that the lists on one line break in their order. A list on one line that stands
joined keeps its spacing, which SQLFluff checks.
*/
async function listEntryEdits(migration: Migration, format: LayoutFormat, cache: RunCache): Promise<LayoutEdit[]> {
    const { text } = migration;
    const groups = await Promise.all(
        migration.statements.map(async (statement) => {
            const isBlock = statement.kind === 'CreateFunctionStmt' || statement.kind === 'DoStmt';
            const body = isBlock ? await listBodyStatements(text, statement, cache) : [];
            return [statement, ...body].flatMap((each) => listStatementLists(text, each));
        }),
    );
    return groups.flatMap((lists) => {
        const broken = selectBrokenLists(text, lists, format);
        return lists.flatMap((list) => {
            const written = text.slice(list.open, list.close + 1);
            const isBroken = broken.has(list);
            const form = isBroken
                ? formatList(text, list, format.unit)
                : `(${list.entries.map(({ start, end }) => text.slice(start, end)).join(', ')})`;
            const isPlaced = isBroken ? written === form : !written.includes('\n');
            if (isPlaced) return [];
            const message = isBroken ? LIST_LAYOUT_MESSAGE : LIST_JOIN_MESSAGE;
            return [{ rule: LIST_LAYOUT_RULE, message, range: { start: list.open, end: list.close + 1 }, form }];
        });
    });
}

export const POSTGRES_LIST_LAYOUT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/list-layout': {
        check: (session, planned) =>
            reportLayoutEdits(session, planned, (migration, format) =>
                listEntryEdits(migration, format, session.cache),
            ),
        fix: (session, planned) =>
            fixLayoutEdits(
                session,
                planned,
                [(migration, format) => listEntryEdits(migration, format, session.cache)],
                'bodies',
            ),
        explanations: LIST_LAYOUT_EXPLANATIONS,
    },
};
