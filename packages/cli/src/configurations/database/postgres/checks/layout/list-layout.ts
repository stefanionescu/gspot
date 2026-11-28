import type { Session } from '#cli/types/tools.ts';
import type { TextRange } from '#cli/types/system.ts';
import { selectFormat } from '#cli/settings/tables.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { SQL_FILES } from '#cli/config/configurations/language.ts';
import { maskSqlText, listSqlTokens } from '#cli/parsers/code/sql.ts';
import type { Migration } from '#cli/types/configurations/database.ts';
import type { CheckCode, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { rewriteMigration } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import { LIST_LAYOUT_EXPLANATIONS } from '#cli/configurations/database/postgres/checks/layout/explanations.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    COMMENT_TOKENS,
    LIST_LAYOUT_RULE,
    LIST_PARENTHESES,
    LIST_JOIN_MESSAGE,
    LIST_LAYOUT_MESSAGE,
} from '#cli/config/configurations/postgres.ts';

// The offsets of a list point into the migration text: its parentheses, and the range of each entry without spaces.
type SqlList = { open: number; close: number; entries: TextRange[] };

type ListFormat = { width: number; unit: string };

// The lines that hold the lists of a statement, written in their forms, and the offset of each joined list in them.
type WrittenLists = { written: string; joined: Map<SqlList, number> };

type PlacedList = { list: SqlList; form: string; message: string };

/**
List the top-level parentheses of a masked statement as pairs of offsets.
*/
function listTopParentheses(masked: string): Array<[number, number]> {
    const pairs: Array<[number, number]> = [];
    let depth = 0;
    let open = 0;
    for (const [index, character] of masked.split('').entries()) {
        if (character === '(' && depth++ === 0) open = index;
        else if (character === ')' && --depth === 0) pairs.push([open, index]);
    }
    return pairs;
}

/**
Split a list at its top-level commas. The masked text finds the commas, and the source trims each entry, because a
string at the end of an entry, such as a default value, is blank in the masked text.
*/
function splitEntries(source: string, masked: string, open: number, close: number): TextRange[] {
    const entries: TextRange[] = [];
    let depth = 0;
    let start = open + 1;
    for (let index = open + 1; index <= close; index += 1) {
        const character = masked[index];
        if (character === '(') depth += 1;
        else if (character === ')' && index < close) depth -= 1;
        else if ((character === ',' && depth === 0) || index === close) {
            const text = source.slice(start, index);
            const lead = text.length - text.trimStart().length;
            entries.push({ start: start + lead, end: start + text.trimEnd().length });
            start = index + 1;
        }
    }
    return entries;
}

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

function joinList(text: string, list: SqlList): string {
    return `(${list.entries.map(({ start, end }) => text.slice(start, end)).join(', ')})`;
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
        written += broken.has(list) ? formatList(text, list, unit) : joinList(text, list);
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
function chooseBrokenLists(text: string, lists: readonly SqlList[], format: ListFormat): Set<SqlList> {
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
function listMisplacedLists(migration: Migration, format: ListFormat): PlacedList[] {
    const { text } = migration;
    return migration.statements.flatMap((statement) => {
        const lists = listStatementLists(text, statement);
        const broken = chooseBrokenLists(text, lists, format);
        return lists.flatMap((list) => {
            const written = text.slice(list.open, list.close + 1);
            const isBroken = broken.has(list);
            const form = isBroken ? formatList(text, list, format.unit) : joinList(text, list);
            const isPlaced = isBroken ? written === form : !written.includes('\n');
            return isPlaced ? [] : [{ list, form, message: isBroken ? LIST_LAYOUT_MESSAGE : LIST_JOIN_MESSAGE }];
        });
    });
}

function readListFormat(planned: PlannedCheck): ListFormat {
    const {
        print_width: width,
        indent_style: style,
        indent_width: size,
    } = selectFormat(planned.scope.settings, SQL_FILES);
    return { width, unit: style === 'tab' ? '\t' : ' '.repeat(size) };
}

async function checkListLayout(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const format = readListFormat(planned);
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    return migrations.flatMap((migration) =>
        listMisplacedLists(migration, format).map(({ list, message }) => ({
            file: migration.path,
            ...getPosition(migration.text, list.open),
            rule: LIST_LAYOUT_RULE,
            message,
            fixable: true,
        })),
    );
}

/**
Write each reported list in its form, from the last list up so that the offsets of the lists above stay true.
*/
async function fixListLayout(session: CheckSession, planned: PlannedCheck): Promise<string[]> {
    const format = readListFormat(planned);
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    const edit = (written: Migration): string => {
        let text = written.text;
        for (const { list, form } of listMisplacedLists(written, format).toReversed())
            text = `${text.slice(0, list.open)}${form}${text.slice(list.close + 1)}`;
        return text;
    };
    const written = await Promise.all(
        migrations.map(async (migration) =>
            (await rewriteMigration(session, migration, edit, 'same')) ? [migration.path] : [],
        ),
    );
    return written.flat();
}

export const POSTGRES_LIST_LAYOUT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/list-layout': { check: checkListLayout, fix: fixListLayout, explanations: LIST_LAYOUT_EXPLANATIONS },
};
