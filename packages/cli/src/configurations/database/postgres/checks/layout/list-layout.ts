import type { CheckCode } from '#cli/types/engine.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';
import type { RunCache, TextRange } from '#cli/types/system.ts';
import type { CodeBlock, SqlStatement } from '#cli/types/parsers.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import { listBodyStatements } from '#cli/parsers/code/placed-queries.ts';
import { findFunctionBody, getFunctionLanguage } from '#cli/parsers/code/plpgsql.ts';
import { listSqlTokens, listTextOffsets, findClosingBracket } from '#cli/parsers/code/sql.ts';
import { fixLayoutEdits, reportLayoutEdits } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import { splitEntries, listTopParentheses } from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';

import type {
    SqlList,
    Migration,
    LayoutFormat,
    SearchedText,
    WrittenLists,
} from '#cli/types/configurations/postgres.ts';
import {
    COMMENT_TOKENS,
    CALL_ENTRY_SIZE,
    JSON_BUILD_CALL,
    LIST_LAYOUT_RULE,
    LIST_PARENTHESES,
    LIST_JOIN_MESSAGE,
    LIST_LAYOUT_MESSAGE,
    LIST_LAYOUT_EXPLANATIONS,
} from '#cli/config/configurations/postgres/layout.ts';

/**
Build the text of a range of the migration that this check searches for lists, with its tokens, such as its strings and
comments, masked so that the brackets and commas in them do not count.
*/
function buildSearchedText(text: string, range: TextRange): SearchedText {
    const source = text.slice(range.start, range.end);
    const tokens = listSqlTokens(source).toArray();
    return {
        start: range.start,
        source,
        tokens,
        masked: replaceRanges(source, ' '.repeat(source.length), tokens),
    };
}

/**
List the lists that the brackets of a searched text hold, with `size` ranges of the migration in each entry. A list
holds two entries or more and no comment, and its ranges fill its last entry.
*/
function listBracketedLists(
    searched: SearchedText,
    brackets: ReadonlyArray<[number, number]>,
    size: number,
): SqlList[] {
    const { start, source, tokens, masked } = searched;
    return brackets.flatMap(([open, close]) => {
        const ranges = splitEntries(source, masked, open, close).map((range) => ({
            start: start + range.start,
            end: start + range.end,
        }));
        const hasComment = tokens.some(
            (token) => COMMENT_TOKENS.has(token.kind) && token.start > open && token.start < close,
        );
        if (hasComment || ranges.length % size !== 0 || ranges.length <= size) return [];
        const entries = ranges.flatMap((_, index) => (index % size === 0 ? [ranges.slice(index, index + size)] : []));
        return [{ open: start + open, close: start + close, entries }];
    });
}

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
List the lists that the parentheses of a statement hold, each entry one column, parameter, or argument type. An
INSERT holds a column list only when it names its columns.
*/
function listStatementLists(statement: SqlStatement, searched: SearchedText): SqlList[] {
    const choice = LIST_PARENTHESES[statement.kind];
    if (choice === undefined || (statement.kind === 'InsertStmt' && statement.fields.cols === undefined)) return [];
    const from = findListsStart(searched.source, statement);
    const parentheses = listTopParentheses(searched.masked).filter(([open]) => open >= from);
    return listBracketedLists(searched, choice === 'first' ? parentheses.slice(0, 1) : parentheses, 1);
}

/**
List the `json_build_object` and `jsonb_build_object` calls of a searched text, each entry a key with its value. A
call with a key that has no value holds no list.
*/
function listCallLists(searched: SearchedText): SqlList[] {
    const calls = searched.masked
        .matchAll(JSON_BUILD_CALL)
        .filter(({ groups }) => groups?.['keyword'] === undefined)
        .map(({ index, 0: call }): [number, number] => {
            const open = index + call.length - 1;
            return [open, findClosingBracket(searched.masked, open)];
        })
        .toArray();
    return listBracketedLists(searched, calls, CALL_ENTRY_SIZE);
}

/**
List the lists in the body of a function or a DO block: those of its statements, and its calls. Only a `LANGUAGE sql`
or PL/pgSQL body holds SQL, so a body in another language, such as PL/v8, holds no list.
*/
async function listBodyLists(text: string, statement: CodeBlock, cache: RunCache): Promise<SqlList[]> {
    const language = getFunctionLanguage(statement);
    const body = language === 'sql' || language === 'plpgsql' ? findFunctionBody(text, statement) : undefined;
    if (body === undefined) return [];
    const statements = await listBodyStatements(text, statement, body, cache);
    return [
        ...statements.flatMap((each) => listStatementLists(each, buildSearchedText(text, each))),
        ...listCallLists(buildSearchedText(text, { start: body.start, end: body.start + body.text.length })),
    ];
}

/**
Leave out each list with an item that spans lines outside the lists inside it, and return the others in the order of
their text. The check reads the lists from the innermost out, so that a list whose inner lists break stays whole: this
check lays those out too. Only the outermost of the kept lists inside a list blank out, in the order of their text, so
that the blanked ranges stand apart.
*/
function dropSplitLists(text: string, found: readonly SqlList[]): SqlList[] {
    const unsplit: SqlList[] = [];
    const innerFirst = found.toSorted((one, other) => other.open - one.open);
    for (const list of innerFirst) {
        const { open, close } = list;
        const own = text.slice(open, close + 1);
        const nested = unsplit.filter((other) => other.open > open && other.close < close);
        const inner = nested
            .filter((other) => !nested.some((around) => around.open < other.open && around.close > other.close))
            .toSorted((one, other) => one.open - other.open)
            .map((other) => ({ start: other.open - open, end: other.close + 1 - open }));
        const outside = replaceRanges(own, ' '.repeat(own.length), inner);
        const isSplit = list.entries
            .flat()
            .some(({ start, end }) => outside.slice(start - open, end - open).includes('\n'));
        if (!isSplit) unsplit.push(list);
    }
    return unsplit.toReversed();
}

/**
Build the lines that hold the lists of a statement with each list in its form: one item per line for a list in
`broken`, and joined for the others, with each list inside an item in its own form. A broken list takes its indent from
its first line as built, so that a list inside an item moves with that item. It returns those lines and where each list
stands in them.
*/
function buildListLines(
    text: string,
    lists: readonly SqlList[],
    broken: ReadonlySet<SqlList>,
    unit: string,
): WrittenLists {
    let written = '';
    const spans = new Map<SqlList, TextRange>();
    const buildList = (list: SqlList): void => {
        const line = written.slice(written.lastIndexOf('\n') + 1);
        const indent = line.slice(0, line.length - line.trimStart().length);
        const [open, separator, close] = broken.has(list)
            ? [`(\n${indent}${unit}`, `,\n${indent}${unit}`, `\n${indent})`]
            : ['(', ', ', ')'];
        written += open;
        for (const [index, entry] of list.entries.entries()) {
            if (index > 0) written += separator;
            for (const [position, range] of entry.entries()) {
                if (position > 0) written += ', ';
                buildRange(range.start, range.end);
            }
        }
        written += close;
    };
    const buildRange = (start: number, end: number): void => {
        let at = start;
        for (const list of lists) {
            if (list.open < at || list.close >= end) continue;
            written += text.slice(at, list.open);
            const span = { start: written.length, end: written.length };
            spans.set(list, span);
            buildList(list);
            span.end = written.length;
            at = list.close + 1;
        }
        written += text.slice(at, end);
    };
    const [first] = lists;
    const lineEnd = text.indexOf('\n', Math.max(...lists.map(({ close }) => close)));
    buildRange(text.lastIndexOf('\n', (first?.open ?? 0) - 1) + 1, lineEnd === -1 ? text.length : lineEnd);
    return { written, spans };
}

/**
Select the lists of a statement that break, as Prettier does: every list starts joined, then the first joined list on a
line past the print width breaks, until each line of a joined list fits. The choice reads only the items and the text
around the lists, so a fixed statement keeps its forms.
*/
function selectBrokenLists(text: string, lists: readonly SqlList[], format: LayoutFormat): Set<SqlList> {
    const broken = new Set<SqlList>();
    for (;;) {
        const { written, spans } = buildListLines(text, lists, broken, format.unit);
        const long = lists.find((list) => {
            const at = spans.get(list)?.start;
            if (at === undefined || broken.has(list)) return false;
            const lineEnd = written.indexOf('\n', at);
            return (lineEnd === -1 ? written.length : lineEnd) - (written.lastIndexOf('\n', at) + 1) > format.width;
        });
        if (long === undefined) return broken;
        broken.add(long);
    }
}

/**
Build a list as the lines hold it at its span, with each list of `standing` inside it as the migration holds it.
*/
function buildForm(text: string, lines: WrittenLists, span: TextRange, standing: ReadonlySet<SqlList>): string {
    let form = '';
    let at = span.start;
    for (const [other, otherSpan] of lines.spans) {
        if (!standing.has(other) || otherSpan.start < at || otherSpan.end > span.end) continue;
        form += lines.written.slice(at, otherSpan.start) + text.slice(other.open, other.close + 1);
        at = otherSpan.end;
    }
    return form + lines.written.slice(at, span.end);
}

/**
Build the edits of the lists of a statement that leave their form. A list on one line that stays joined keeps its text,
whose spacing SQLFluff checks. A list whose own lines keep their form leaves the edit to the lists inside it, so that
each finding stands at a list that changes.
*/
function buildListEdits(text: string, lists: readonly SqlList[], format: LayoutFormat): LayoutEdit[] {
    const broken = selectBrokenLists(text, lists, format);
    const lines = buildListLines(text, lists, broken, format.unit);
    const kept = new Set(
        lists.filter((list) => !broken.has(list) && !text.slice(list.open, list.close + 1).includes('\n')),
    );
    const edits: LayoutEdit[] = [];
    for (const [list, span] of lines.spans) {
        const own = text.slice(list.open, list.close + 1);
        const form = buildForm(text, lines, span, kept);
        const isCovered = edits.some(({ range }) => list.open < range.end);
        if (isCovered || form === own) continue;
        if (buildForm(text, lines, span, new Set(lists.filter((other) => other !== list))) === own) continue;
        const message = broken.has(list) ? LIST_LAYOUT_MESSAGE : LIST_JOIN_MESSAGE;
        edits.push({ rule: LIST_LAYOUT_RULE, message, range: { start: list.open, end: list.close + 1 }, form });
    }
    return edits;
}

/**
List the lists of a migration that leave their form, with that form. The lists of a statement and of its body take
their forms together, so that the lists on one line break in their order.
*/
async function listEntryEdits(migration: Migration, format: LayoutFormat, cache: RunCache): Promise<LayoutEdit[]> {
    const { text } = migration;
    const groups = await Promise.all(
        migration.statements.map(async (statement) => {
            const searched = buildSearchedText(text, statement);
            const isBlock = statement.kind === 'CreateFunctionStmt' || statement.kind === 'DoStmt';
            const bodyLists = isBlock ? await listBodyLists(text, statement, cache) : [];
            return dropSplitLists(text, [
                ...listStatementLists(statement, searched),
                ...listCallLists(searched),
                ...bodyLists,
            ]);
        }),
    );
    return groups.flatMap((lists) => buildListEdits(text, lists, format));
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
