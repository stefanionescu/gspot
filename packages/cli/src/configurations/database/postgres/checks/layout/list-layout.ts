import type { Session } from '#cli/types/tools.ts';
import type { TextRange } from '#cli/types/system.ts';
import { selectFormat } from '#cli/settings/tables.ts';
import { listSqlTokens } from '#cli/parsers/code/sql.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { SQL_FILES } from '#cli/config/configurations/language.ts';
import type { Migration } from '#cli/types/configurations/database.ts';
import { blankText, getPosition, replaceRanges } from '#cli/system/text/positions.ts';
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
    LIST_LAYOUT_MESSAGE,
} from '#cli/config/configurations/postgres.ts';

// The offsets of a list point into the migration text: its parentheses, and the range of each entry without spaces.
type SqlList = { open: number; close: number; entries: TextRange[] };

type ListFormat = { width: number; unit: string };

/**
Blank the strings, quoted names, comments, and dollar bodies of a statement, so that their parentheses and commas
count for nothing.
*/
function maskStatement(text: string): { masked: string; comments: TextRange[] } {
    const tokens = listSqlTokens(text).toArray();
    return {
        masked: replaceRanges(text, blankText(text), tokens),
        comments: tokens.filter(({ kind }) => COMMENT_TOKENS.has(kind)),
    };
}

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
    const { masked, comments } = maskStatement(source);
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
Tell whether a list needs one item per line: a list that spans lines and differs from that layout, or a list on one
line that is longer than the print width.
*/
function needsBreak(text: string, list: SqlList, format: ListFormat): boolean {
    const written = text.slice(list.open, list.close + 1);
    if (written.includes('\n')) return written !== formatList(text, list, format.unit);
    const lineStart = text.lastIndexOf('\n', list.open - 1) + 1;
    const lineEnd = text.indexOf('\n', list.close);
    return text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd).length > format.width;
}

function readListFormat(planned: PlannedCheck): ListFormat {
    const {
        print_width: width,
        indent_style: style,
        indent_width: size,
    } = selectFormat(planned.scope.settings, SQL_FILES);
    return { width, unit: style === 'tab' ? '\t' : ' '.repeat(size) };
}

function listBrokenLists(migration: Migration, format: ListFormat): SqlList[] {
    return migration.statements
        .flatMap((statement) => listStatementLists(migration.text, statement))
        .filter((list) => needsBreak(migration.text, list, format));
}

async function checkListLayout(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const format = readListFormat(planned);
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    return migrations.flatMap((migration) =>
        listBrokenLists(migration, format).map(({ open }) => ({
            file: migration.path,
            ...getPosition(migration.text, open),
            rule: LIST_LAYOUT_RULE,
            message: LIST_LAYOUT_MESSAGE,
            fixable: true,
        })),
    );
}

/**
Put each item of every reported list on its own line, from the last list up so that the offsets of the lists above
stay true.
*/
async function fixListLayout(session: CheckSession, planned: PlannedCheck): Promise<string[]> {
    const format = readListFormat(planned);
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    const edit = (written: Migration): string => {
        let text = written.text;
        for (const list of listBrokenLists(written, format).toReversed())
            text = `${text.slice(0, list.open)}${formatList(written.text, list, format.unit)}${text.slice(list.close + 1)}`;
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
