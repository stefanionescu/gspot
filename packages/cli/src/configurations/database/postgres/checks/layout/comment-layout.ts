import { getTable } from '#cli/settings/tables.ts';
import type { CheckCode } from '#cli/types/engine/run.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { findFunctionBody } from '#cli/parsers/code/plpgsql.ts';
import type { Migration, LayoutEdit } from '#cli/types/configurations/database.ts';
import type { SqlToken, SqlStatement, BodyStatement } from '#cli/types/parsers.ts';
import { SECTION_BANNER_PATTERN } from '#cli/config/configurations/postgres/sections.ts';
import { listSqlTokens, findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import { COMMENT_LAYOUT_EXPLANATIONS } from '#cli/configurations/database/postgres/checks/layout/explanations.ts';

import {
    fixLayoutEdits,
    readLayoutFormat,
    reportLayoutEdits,
} from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import {
    COMMENT_GAP,
    LIST_MARKER,
    COMMENT_LINE,
    COMMENT_LABEL,
    WHITESPACE_RUN,
    COMMENT_LAYOUT_RULES,
    COMMENT_LAYOUT_MESSAGES,
} from '#cli/config/configurations/postgres/layout.ts';

// A line of a migration: its offsets without the line break, its text, and the line break after it.
type SourceLine = { start: number; end: number; text: string; lineBreak: string };

// A comment on a line of its own: its line, its indent, the white space after `--` that COMMENT_GAP matches, the text
// after it, and whether it sits in the body of a function or a DO block. A banner line is no comment here.
type CommentLine = { line: SourceLine; indent: string; gap: string; text: string; isBody: boolean };

// The comment lines of one paragraph, and the marker of the list item that the paragraph holds, if any.
type Paragraph = { lines: CommentLine[]; marker: string };

function listSourceLines(text: string): SourceLine[] {
    const lines: SourceLine[] = [];
    let start = 0;
    for (const raw of text.split('\n')) {
        const content = raw.endsWith('\r') ? raw.slice(0, -1) : raw;
        lines.push({ start, end: start + content.length, text: content, lineBreak: `${raw.slice(content.length)}\n` });
        start += raw.length + 1;
    }
    return lines;
}

/**
Find the dollar-quoted body of a DO block in the migration text. A DO block holds no other dollar quote.
*/
function findBlockBody(text: string, statement: SqlStatement<'DoStmt'>): BodyStatement | undefined {
    const option = listNodeFields(statement.fields.args, 'DefElem').find(({ defname }) => defname === 'as');
    const source = text.slice(statement.start, statement.end);
    const quote = listSqlTokens(source).find(({ kind }) => kind === 'dollar');
    if (quote === undefined) return undefined;
    const tagLength = source.indexOf('$', quote.start + 1) - quote.start + 1;
    const body = source.slice(quote.start + tagLength, quote.end - tagLength);
    const isBody = body === findNodeFields(option?.arg, 'String')?.sval;
    return isBody ? { start: statement.start + quote.start + tagLength, text: body } : undefined;
}

/**
Map the start of each comment that the rules read to whether it sits in a body. A comment is a line comment outside
every token, or a line comment of the dollar-quoted body of a function or a DO block. A `--` inside any other string,
such as the text of COMMENT ON, a cron command, or a string of a body, starts no comment.
*/
function listCommentStarts(migration: Migration, tokens: readonly SqlToken[]): Map<number, boolean> {
    const { text } = migration;
    const bodies = migration.statements.flatMap((statement) => {
        let body: BodyStatement | undefined;
        if (statement.kind === 'CreateFunctionStmt') body = findFunctionBody(text, statement);
        else if (statement.kind === 'DoStmt') body = findBlockBody(text, statement);
        return body === undefined ? [] : [body];
    });
    const outer = tokens
        .filter(({ kind }) => kind === 'line-comment')
        .map(({ start }): [number, boolean] => [start, false]);
    const inner = bodies.flatMap((body) =>
        listSqlTokens(body.text)
            .filter(({ kind }) => kind === 'line-comment')
            .map(({ start }): [number, boolean] => [body.start + start, true])
            .toArray(),
    );
    return new Map([...outer, ...inner]);
}

/**
Read the comment of each line: a comment that starts the line, whatever follows its `--`. A line inside a string or a
block comment, and a banner line, hold none.
*/
function readCommentLines(
    migration: Migration,
    tokens: readonly SqlToken[],
    lines: readonly SourceLine[],
): Array<CommentLine | undefined> {
    const starts = listCommentStarts(migration, tokens);
    return lines.map((line) => {
        const isBody = starts.get(line.start + line.text.length - line.text.trimStart().length);
        const matched = COMMENT_LINE.exec(line.text);
        if (isBody === undefined || matched === null || SECTION_BANNER_PATTERN.test(line.text.trim())) return undefined;
        const [, indent = '', after = ''] = matched;
        const [gap = ''] = COMMENT_GAP.exec(after) ?? [];
        return { line, indent, gap, text: after.slice(gap.length).trimEnd(), isBody };
    });
}

/**
List the lines that hold only comment text, by their index: a line that starts with `--`, and a line that a block
comment holds from its first to its last character, as the lines inside it and the line that ends it do.
*/
function listCommentedLines(tokens: readonly SqlToken[], lines: readonly SourceLine[]): Set<number> {
    const blocks = tokens.filter(({ kind }) => kind === 'block-comment');
    return new Set(
        lines.flatMap(({ start, text }, index) => {
            const first = start + text.length - text.trimStart().length;
            const last = start + text.trimEnd().length;
            const isBlock = blocks.some((block) => block.start <= first && last <= block.end);
            return isBlock || text.trimStart().startsWith('--') ? [index] : [];
        }),
    );
}

/**
List the edits that put one space between `--` and the text of a comment that follows it straight away or after a tab.
More spaces stay, as they indent the text.
*/
function listSpaceEdits(comments: ReadonlyArray<CommentLine | undefined>): LayoutEdit[] {
    return comments.flatMap((comment) => {
        if (comment === undefined || comment.text === '' || comment.gap === ' ') return [];
        const start = comment.line.start + comment.indent.length + '--'.length;
        return [
            {
                rule: COMMENT_LAYOUT_RULES.space,
                message: COMMENT_LAYOUT_MESSAGES.space,
                range: { start, end: start + comment.gap.length },
                form: ' ',
            },
        ];
    });
}

/**
List the edits that delete a bare `--` line between two comment lines.
*/
function listEmptyLineEdits(comments: ReadonlyArray<CommentLine | undefined>): LayoutEdit[] {
    return comments.flatMap((comment, index) => {
        const isBetween = comments[index - 1] !== undefined && comments[index + 1] !== undefined;
        if (comment?.text !== '' || !isBetween) return [];
        return [
            {
                rule: COMMENT_LAYOUT_RULES.empty,
                message: COMMENT_LAYOUT_MESSAGES.empty,
                range: { start: comment.line.start, end: comment.line.end + comment.line.lineBreak.length },
                form: '',
            },
        ];
    });
}

/**
List the edits that put a blank line before a comment block outside bodies that follows a line of code. A line that
ends with an opening bracket, such as the first line of a table, needs none, and neither does one after a comment.
*/
function listSpacingEdits(
    lines: readonly SourceLine[],
    comments: ReadonlyArray<CommentLine | undefined>,
    commented: ReadonlySet<number>,
): LayoutEdit[] {
    return comments.flatMap((comment, index) => {
        const previous = lines[index - 1]?.text.trim() ?? '';
        // A comment or a banner line before the block is part of it, and a blank line already separates it.
        const isAfterCode = previous !== '' && !previous.endsWith('(') && !commented.has(index - 1);
        if (comment === undefined || comment.isBody || !isAfterCode) return [];
        return [
            {
                rule: COMMENT_LAYOUT_RULES.spacing,
                message: COMMENT_LAYOUT_MESSAGES.spacing,
                range: { start: comment.line.start, end: comment.line.start },
                form: comment.line.lineBreak,
            },
        ];
    });
}

/**
Tell whether a comment line continues a paragraph: it has the indent of the paragraph, hangs under its text, and starts
no paragraph of its own, as a list item, a label line, and an empty line do.
*/
function continues(paragraph: Paragraph, comment: CommentLine): boolean {
    const [first] = paragraph.lines;
    const hanging = ' '.repeat(paragraph.marker.length);
    const isStart = LIST_MARKER.test(comment.text) || COMMENT_LABEL.test(comment.text) || comment.text === '';
    const isHung = comment.text.startsWith(hanging) && comment.text[hanging.length] !== ' ';
    return first?.indent === comment.indent && first.isBody === comment.isBody && !isStart && isHung;
}

function listParagraphs(comments: ReadonlyArray<CommentLine | undefined>): Paragraph[] {
    const paragraphs: Paragraph[] = [];
    let last: Paragraph | undefined;
    for (const comment of comments) {
        if (comment === undefined || comment.text === '') last = undefined;
        else if (last !== undefined && continues(last, comment)) last.lines.push(comment);
        else {
            last = { lines: [comment], marker: LIST_MARKER.exec(comment.text)?.[0] ?? '' };
            paragraphs.push(last);
        }
    }
    return paragraphs;
}

/**
Refill a paragraph greedily to the width, in characters: each line takes the words that fit after its prefix, which puts
one space after `--`. The lines after the first of a list item hang under the text of the item. A word longer than the
width stands on a line of its own.
*/
function refillParagraph(paragraph: Paragraph, first: CommentLine, width: number): string {
    const prefix = `${first.indent}-- ${paragraph.marker}`;
    const hanging = `${first.indent}-- ${' '.repeat(paragraph.marker.length)}`;
    const words = paragraph.lines
        .flatMap(({ text }, index) => (index === 0 ? text.slice(paragraph.marker.length) : text).split(WHITESPACE_RUN))
        .filter((word) => word !== '');
    const filled: string[] = [];
    let line = prefix;
    for (const word of words) {
        if (line.length > prefix.length && [...`${line} ${word}`].length > width) {
            filled.push(line);
            line = hanging;
        }
        line += line.length === prefix.length ? word : ` ${word}`;
    }
    return [...filled, line].join(first.line.lineBreak);
}

/**
List the edits that refill each paragraph of comments with a line past the width. A line counts its characters, not
their UTF-16 code units, as it reads with one space after `--`.
*/
function listWidthEdits(comments: ReadonlyArray<CommentLine | undefined>, width: number): LayoutEdit[] {
    return listParagraphs(comments).flatMap((paragraph) => {
        const [first] = paragraph.lines;
        const last = paragraph.lines.at(-1);
        if (first === undefined || last === undefined) return [];
        if (paragraph.lines.every(({ indent, text }) => [...`${indent}-- ${text}`].length <= width)) return [];
        return [
            {
                rule: COMMENT_LAYOUT_RULES.width,
                message: COMMENT_LAYOUT_MESSAGES.width,
                range: { start: first.line.start, end: last.line.end },
                form: refillParagraph(paragraph, first, width),
            },
        ];
    });
}

/**
List the edits that keep the comments of a migration in width, with one space after `--`, and without empty lines, and
that put a blank line before each comment block outside bodies that follows code.
*/
function listCommentEdits(migration: Migration, width: number): LayoutEdit[] {
    const { text } = migration;
    const tokens = listSqlTokens(text).toArray();
    const lines = listSourceLines(text);
    const comments = readCommentLines(migration, tokens, lines);
    return [
        ...listSpaceEdits(comments),
        ...listEmptyLineEdits(comments),
        ...listSpacingEdits(lines, comments, listCommentedLines(tokens, lines)),
        ...listWidthEdits(comments, width),
    ].filter(({ range, form }) => form !== text.slice(range.start, range.end));
}

function readCommentWidth(planned: PlannedCheck): number {
    return getTable(planned.scope.settings, 'postgres').comment_width ?? readLayoutFormat(planned).width;
}

export const POSTGRES_COMMENT_LAYOUT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/comment-layout': {
        check: (session, planned) =>
            reportLayoutEdits(session, planned, (migration) => listCommentEdits(migration, readCommentWidth(planned))),
        // The guard compares the bodies of functions and DO blocks without their comments, which are part of their text.
        // The spaces after `--` go in first, in a pass of their own, so that no refill of the same line overlaps them.
        fix: (session, planned) =>
            fixLayoutEdits(
                session,
                planned,
                [
                    (migration) =>
                        listCommentEdits(migration, readCommentWidth(planned)).filter(
                            ({ rule }) => rule === COMMENT_LAYOUT_RULES.space,
                        ),
                    (migration) => listCommentEdits(migration, readCommentWidth(planned)),
                ],
                'comments',
            ),
        explanations: COMMENT_LAYOUT_EXPLANATIONS,
    },
};
