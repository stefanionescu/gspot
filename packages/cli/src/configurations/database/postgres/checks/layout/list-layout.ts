import type { TextRange } from '#cli/types/system.ts';
import type { CheckCode } from '#cli/types/engine/run.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { maskSqlText, listSqlTokens } from '#cli/parsers/code/sql.ts';
import type { Migration, LayoutEdit, LayoutFormat } from '#cli/types/configurations/database.ts';
import { LIST_LAYOUT_EXPLANATIONS } from '#cli/configurations/database/postgres/checks/layout/explanations.ts';
import { splitEntries, listTopParentheses } from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';

import {
    fixLayoutEdits,
    readLayoutFormat,
    reportLayoutEdits,
} from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import {
    COMMENT_TOKENS,
    LIST_LAYOUT_RULE,
    LIST_PARENTHESES,
    LIST_JOIN_MESSAGE,
    LIST_LAYOUT_MESSAGE,
} from '#cli/config/configurations/postgres/layout.ts';

// The offsets of a list point into the migration text: its parentheses, and the range of each entry without spaces.
type SqlList = { open: number; close: number; entries: TextRange[] };

// The lines that hold the lists of a statement, written in their forms, and the offset of each joined list in them.
type WrittenLists = { written: string; joined: Map<SqlList, number> };

/**
List the lists of a statement that this check lays out: two entries or more, with no comment and no item that spans
lines. An INSERT holds a column list only when it names its columns.
*/
function listStatementLists(text: string, statement: SqlStatement): SqlList[] {
    const choice = LIST_PARENTHESES[statement.kind];
    if (choice === undefined || (statement.kind === 'InsertStmt' && statement.fields.cols === undefined)) return [];
    const source = text.slice(statement.start, statement.end);
    const masked = maskSqlText(source);
    const comments = listSqlTokens(source)
        .filter(({ kind }) => COMMENT_TOKENS.has(kind))
        .toArray();
    const pairs = listTopParentheses(masked);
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
Write the lines that hold the lists of a statement with each list in its form: one item per line for a list in
`broken`, joined for the others. It returns those lines and the offset of each joined list in them.
*/
function writeLists(text: string, lists: readonly SqlList[], broken: ReadonlySet<SqlList>, unit: string): WrittenLists {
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
Choose the lists of a statement that break, as Prettier does: every list starts joined, then the first joined list on a
line past the print width breaks, until each line of a joined list fits. The choice reads only the items and the text
around the lists, so a fixed statement keeps its forms.
*/
function chooseBrokenLists(text: string, lists: readonly SqlList[], format: LayoutFormat): Set<SqlList> {
    const broken = new Set<SqlList>();
    for (;;) {
        const { written, joined } = writeLists(text, lists, broken, format.unit);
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
List the lists of a migration that leave their form, with that form. A list on one line that stands joined keeps its
spacing, which SQLFluff checks.
*/
function listEntryEdits(migration: Migration, format: LayoutFormat): LayoutEdit[] {
    const { text } = migration;
    return migration.statements.flatMap((statement) => {
        const lists = listStatementLists(text, statement);
        const broken = chooseBrokenLists(text, lists, format);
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
            reportLayoutEdits(session, planned, (migration) => listEntryEdits(migration, readLayoutFormat(planned))),
        fix: (session, planned) =>
            fixLayoutEdits(
                session,
                planned,
                [(migration) => listEntryEdits(migration, readLayoutFormat(planned))],
                'same',
            ),
        explanations: LIST_LAYOUT_EXPLANATIONS,
    },
};
