import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import type { SqlToken } from '#cli/types/parsers.ts';
import { listSqlTokens } from '#cli/parsers/code/sql.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { LayoutEdit } from '#cli/types/configurations/database.ts';
import type { CheckCode, CheckFinding, CheckSession } from '#cli/types/engine/run.ts';
import { SECTION_BANNER_PATTERN } from '#cli/config/configurations/postgres/sections.ts';
import { COMMENT_LAYOUT_EXPLANATIONS } from '#cli/configurations/database/postgres/checks/layout/explanations.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    isFixAllowed,
    applyLayoutEdits,
    readLayoutFormat,
    rewriteMigration,
    reportLayoutEdits,
} from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import {
    LIST_MARKER,
    COMMENT_LINE,
    COMMENT_LABEL,
    WHITESPACE_RUN,
    COMMENT_LAYOUT_RULES,
    COMMENT_LAYOUT_MESSAGES,
} from '#cli/config/configurations/postgres/layout.ts';

// A line of a migration: its offsets without the line break, its text, and the line break after it.
type SourceLine = { start: number; end: number; text: string; lineBreak: string };

// A comment on a line of its own: its line, its indent, the text after `--` and one space, and whether it sits in a
// dollar-quoted body. A banner line is no comment here.
type CommentLine = { line: SourceLine; indent: string; text: string; isBody: boolean };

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
Tell where the `--` of a line stands: at the start of a comment token, inside a dollar-quoted body, or elsewhere, such as
inside a string.
*/
function readCommentPlace(token: SqlToken | undefined, at: number): 'comment' | 'body' | undefined {
    if (token?.kind === 'line-comment' && token.start === at) return 'comment';
    return token?.kind === 'dollar' && token.start < at ? 'body' : undefined;
}

function readCommentLine(line: SourceLine, place: 'comment' | 'body' | undefined): CommentLine | undefined {
    const matched = COMMENT_LINE.exec(line.text);
    if (matched === null || place === undefined || SECTION_BANNER_PATTERN.test(line.text.trim())) return undefined;
    const [, indent = '', commentText = ''] = matched;
    return { line, indent, text: commentText.trimEnd(), isBody: place === 'body' };
}

/**
Read the comment of each line: a `--` comment that starts the line outside every token, or a comment line inside a
dollar-quoted body. A line inside a string or a block comment, and a banner line, hold none.
*/
function readCommentLines(text: string, lines: readonly SourceLine[]): Array<CommentLine | undefined> {
    const tokens = listSqlTokens(text).toArray();
    let tokenIndex = 0;
    return lines.map((line) => {
        const at = line.start + line.text.length - line.text.trimStart().length;
        while ((tokens[tokenIndex]?.end ?? Infinity) <= at) tokenIndex += 1;
        return readCommentLine(line, readCommentPlace(tokens[tokenIndex], at));
    });
}

function buildEdit(rule: keyof typeof COMMENT_LAYOUT_RULES, start: number, end: number, form: string): LayoutEdit {
    return { rule: COMMENT_LAYOUT_RULES[rule], message: COMMENT_LAYOUT_MESSAGES[rule], range: { start, end }, form };
}

/**
List the edits that delete a bare `--` line between two comment lines.
*/
function listEmptyLineEdits(comments: ReadonlyArray<CommentLine | undefined>): LayoutEdit[] {
    return comments.flatMap((comment, index) => {
        const isBetween = comments[index - 1] !== undefined && comments[index + 1] !== undefined;
        if (comment?.text !== '' || !isBetween) return [];
        return [buildEdit('empty', comment.line.start, comment.line.end + comment.line.lineBreak.length, '')];
    });
}

/**
List the edits that put a blank line before a comment block outside bodies that follows a line of code. A line that
ends with an opening bracket, such as the first line of a table, needs none, and neither does one after a comment.
*/
function listSpacingEdits(
    lines: readonly SourceLine[],
    comments: ReadonlyArray<CommentLine | undefined>,
): LayoutEdit[] {
    return comments.flatMap((comment, index) => {
        const previous = lines[index - 1]?.text.trim() ?? '';
        // A comment or a banner line before the block is part of it, and a blank line already separates it.
        const isAfterCode = previous !== '' && !previous.startsWith('--') && !previous.endsWith('(');
        if (comment === undefined || comment.isBody || !isAfterCode) return [];
        return [buildEdit('spacing', comment.line.start, comment.line.start, comment.line.lineBreak)];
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

function listParagraphWords({ lines, marker }: Paragraph): string[] {
    return lines
        .flatMap(({ text }, index) => (index === 0 ? text.slice(marker.length) : text).split(WHITESPACE_RUN))
        .filter((word) => word !== '');
}

/**
Refill a paragraph greedily to the width: each line takes the words that fit after its prefix. The lines after the first
of a list item hang under the text of the item. A word longer than the width stands on a line of its own.
*/
function refillParagraph(paragraph: Paragraph, first: CommentLine, width: number): string {
    const prefix = `${first.indent}-- ${paragraph.marker}`;
    const hanging = `${first.indent}-- ${' '.repeat(paragraph.marker.length)}`;
    const filled: string[] = [];
    let line = prefix;
    for (const word of listParagraphWords(paragraph)) {
        if (line.length > prefix.length && line.length + 1 + word.length > width) {
            filled.push(line);
            line = hanging;
        }
        line += line.length === prefix.length ? word : ` ${word}`;
    }
    return [...filled, line].join(first.line.lineBreak);
}

/**
List the edits that refill each paragraph of comments with a line past the width.
*/
function listWidthEdits(comments: ReadonlyArray<CommentLine | undefined>, width: number): LayoutEdit[] {
    return listParagraphs(comments).flatMap((paragraph) => {
        const [first] = paragraph.lines;
        const last = paragraph.lines.at(-1);
        if (first === undefined || last === undefined) return [];
        if (paragraph.lines.every(({ line }) => line.text.length <= width)) return [];
        return [buildEdit('width', first.line.start, last.line.end, refillParagraph(paragraph, first, width))];
    });
}

/**
List the edits that keep the comments of a migration in width and without empty lines, and that put a blank line before
each comment block outside bodies that follows code.
*/
function listCommentEdits(text: string, width: number): LayoutEdit[] {
    const lines = listSourceLines(text);
    const comments = readCommentLines(text, lines);
    return [
        ...listEmptyLineEdits(comments),
        ...listSpacingEdits(lines, comments),
        ...listWidthEdits(comments, width),
    ].filter(({ range, form }) => form !== text.slice(range.start, range.end));
}

function readCommentWidth(planned: PlannedCheck): number {
    return getTable(planned.scope.settings, 'postgres').comment_width ?? readLayoutFormat(planned).width;
}

function checkCommentLayout(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const width = readCommentWidth(planned);
    return reportLayoutEdits(session, planned, (migration) => listCommentEdits(migration.text, width));
}

/**
Write the comment edits of each migration. The guard compares the statements without their comments, because a comment
inside a function body is part of its text.
*/
async function fixCommentLayout(session: CheckSession, planned: PlannedCheck): Promise<string[]> {
    const width = readCommentWidth(planned);
    const migrations = listUnfrozenMigrations(await readParsedMigrations(session, planned), planned);
    const written = await Promise.all(
        migrations.map(async (migration) => {
            const isWritten = await rewriteMigration(
                session,
                migration,
                (read) =>
                    applyLayoutEdits(
                        read.text,
                        listCommentEdits(read.text, width).filter(({ rule }) =>
                            isFixAllowed(session, planned, read.path, rule),
                        ),
                    ),
                'comments',
            );
            return isWritten ? [migration.path] : [];
        }),
    );
    return written.flat();
}

export const POSTGRES_COMMENT_LAYOUT_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/comment-layout': {
        check: checkCommentLayout,
        fix: fixCommentLayout,
        explanations: COMMENT_LAYOUT_EXPLANATIONS,
    },
};
