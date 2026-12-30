import { remember } from '#cli/system/cache.ts';
import { WHITESPACE_RUN } from '#cli/config/system.ts';
import type { SqlToken } from '#cli/types/parsers/sql.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';
import type { RunCache, TextRange } from '#cli/types/system.ts';
import { maskSqlTokens, listSqlTokens } from '#cli/parsers/code/sql/tokens.ts';

import {
    SQL_SPACE,
    MASK_FILLER,
    COMMENT_TOKENS,
    BRACKET_SPACING,
    CLOSING_BRACKETS,
    OPENING_BRACKETS,
} from '#cli/config/configurations/postgres/layout.ts';

/**
Keep comments in place and preserve line breaks inside quoted text.
*/
export function canChangeLayout(source: string): boolean {
    for (const { kind, start, end } of listSqlTokens(source)) {
        if (COMMENT_TOKENS.has(kind) || source.slice(start, end).includes('\n')) return false;
    }
    return true;
}

/**
List the top-level parentheses of a masked statement as pairs of offsets. A parenthesis inside square brackets, such as
those of an ARRAY, is not at the top.
*/
export function listTopParentheses(masked: string): Array<[number, number]> {
    const pairs: Array<[number, number]> = [];
    let depth = 0;
    let open = 0;
    for (const [index, character] of masked.split('').entries()) {
        if (OPENING_BRACKETS.has(character) && depth++ === 0) open = index;
        else if (CLOSING_BRACKETS.has(character) && --depth === 0 && character === ')') pairs.push([open, index]);
    }
    return pairs;
}

/**
Split a list at its top-level commas, outside every inner parenthesis and square bracket. The masked text finds the
commas, and the source trims each entry, because a string at the end of an entry, such as a default value, is blank in
the masked text. An entry drops only the white space that PostgreSQL reads between tokens, so a name that starts with a
no-break space keeps it.
*/
export function splitEntries(source: string, masked: string, open: number, close: number): TextRange[] {
    const entries: TextRange[] = [];
    let depth = 0;
    let start = open + 1;
    for (let index = open + 1; index <= close; index += 1) {
        const character = masked.charAt(index);
        if (OPENING_BRACKETS.has(character)) depth += 1;
        else if (CLOSING_BRACKETS.has(character) && index < close) depth -= 1;
        else if ((character === ',' && depth === 0) || index === close) {
            entries.push({ start, end: index });
            start = index + 1;
        }
    }
    return entries.map((entry) => {
        let { start: from, end: to } = entry;
        while (from < to && SQL_SPACE.test(source.charAt(from))) from += 1;
        while (to > from && SQL_SPACE.test(source.charAt(to - 1))) to -= 1;
        return { start: from, end: to };
    });
}

/**
Write each run of white space outside parentheses, square brackets, and tokens as one space. The text inside brackets
keeps its lines.
*/
export function collapseOutsideBrackets(source: string): string {
    const masked = maskSqlTokens(source, MASK_FILLER);
    let depth = 0;
    let collapsed = '';
    let at = 0;
    for (const { index, 0: matched } of masked.matchAll(BRACKET_SPACING)) {
        collapsed += source.slice(at, index);
        at = index + matched.length;
        if (OPENING_BRACKETS.has(matched)) depth += 1;
        else if (CLOSING_BRACKETS.has(matched)) depth -= 1;
        collapsed += depth === 0 && matched.trim() === '' ? ' ' : matched;
    }
    return collapsed + source.slice(at);
}

/**
Mask the tokens of SQL text and the text inside its parentheses and square brackets, so that a pattern finds only what
stands at the top of the statement. The outer brackets stay.
*/
export function maskNestedText(source: string): string {
    let depth = 0;
    return maskSqlTokens(source, MASK_FILLER)
        .split('')
        .map((character) => {
            if (CLOSING_BRACKETS.has(character)) depth -= 1;
            const isNested = depth > 0;
            if (OPENING_BRACKETS.has(character)) depth += 1;
            return isNested ? MASK_FILLER : character;
        })
        .join('');
}

/**
Write SQL text on one line: each run of white space outside tokens as one space, and none at the ends or inside the edge
of a bracket.
*/
export function joinSqlText(source: string): string {
    const masked = maskSqlTokens(source, MASK_FILLER);
    let joined = '';
    let at = 0;
    for (const { index, 0: run } of masked.matchAll(WHITESPACE_RUN)) {
        joined += source.slice(at, index);
        at = index + run.length;
        const isEdge = index === 0 || at === masked.length || masked[index - 1] === '(' || masked[at] === ')';
        joined += isEdge ? '' : ' ';
    }
    return joined + source.slice(at);
}

const COMMENTED_LINES = Symbol('commented lines');

/**
Tell whether a comment sits directly above the line of an offset. The line above holds only comments and white space,
and no code stands before the first comment that reaches it, so a comment after the statement above does not count. The
tokens leave out a `--` inside a string or a dollar body. The check reads the lines of a text once for each run.
*/
export function hasCommentAbove(text: string, start: number, cache: RunCache): boolean {
    const lineStart = text.lastIndexOf('\n', start - 1) + 1;
    const commented = remember(cache, COMMENTED_LINES, text, () => {
        const comments = listSqlTokens(text)
            .filter(({ kind }) => COMMENT_TOKENS.has(kind))
            .toArray();
        const blanked = replaceRanges(text, ' '.repeat(text.length), comments);
        // The line where each comment ends, keyed by the start of the line below it, with the first comment to reach it.
        const ends = new Map<number, { above: number; first: SqlToken }>();
        for (const comment of comments) {
            const below = text.indexOf('\n', comment.end - 1) + 1;
            const above = text.lastIndexOf('\n', comment.end - 1) + 1;
            if (below > 0 && !ends.has(below)) ends.set(below, { above, first: comment });
        }
        return new Set(
            ends
                .entries()
                .filter(([below, { above, first }]) => {
                    const opening = text.lastIndexOf('\n', first.start - 1) + 1;
                    return (
                        blanked.slice(above, below).trim() === '' && blanked.slice(opening, first.start).trim() === ''
                    );
                })
                .map(([below]) => below),
        );
    });
    return commented.has(lineStart);
}

/**
The caller places the first line. The other lines move by the same amount to keep nested SQL aligned.
*/
export function replaceContinuationIndent(text: string, before: string, after: string): string {
    const lines = text.split('\n');
    for (const [index, line] of lines.entries()) {
        if (index > 0 && line.startsWith(before)) lines[index] = `${after}${line.slice(before.length)}`;
    }
    return lines.join('\n');
}
