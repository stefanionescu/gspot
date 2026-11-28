import type { TextRange } from '#cli/types/system.ts';
import { listSqlTokens } from '#cli/parsers/code/sql.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';

import {
    TOKEN_COVER,
    COMMENT_TOKENS,
    WHITESPACE_RUN,
    BRACKET_SPACING,
} from '#cli/config/configurations/postgres/layout.ts';

/**
List the top-level parentheses of a masked statement as pairs of offsets.
*/
export function listTopParentheses(masked: string): Array<[number, number]> {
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
export function splitEntries(source: string, masked: string, open: number, close: number): TextRange[] {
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
Cover each token of SQL text, such as a string, a quoted name, a comment, or a cast, with a character that is not white
space, so that the white space and the brackets left in the text belong to the statement.
*/
export function coverSqlTokens(source: string): string {
    return replaceRanges(source, TOKEN_COVER.repeat(source.length), listSqlTokens(source).toArray());
}

/**
Write each run of white space outside brackets and tokens as one space. The text inside brackets keeps its lines.
*/
export function collapseOutsideParentheses(source: string): string {
    let depth = 0;
    let collapsed = '';
    let at = 0;
    for (const { index, 0: matched } of coverSqlTokens(source).matchAll(BRACKET_SPACING)) {
        collapsed += source.slice(at, index);
        at = index + matched.length;
        if (matched === '(') depth += 1;
        else if (matched === ')') depth -= 1;
        collapsed += depth === 0 && matched.trim() === '' ? ' ' : matched;
    }
    return collapsed + source.slice(at);
}

/**
Cover the tokens of SQL text and the text inside its brackets, so that a pattern finds only what stands at the top of the
statement. The outer brackets stay.
*/
export function coverNestedText(source: string): string {
    let depth = 0;
    return coverSqlTokens(source)
        .split('')
        .map((character) => {
            if (character === ')') depth -= 1;
            const isNested = depth > 0;
            if (character === '(') depth += 1;
            return isNested ? TOKEN_COVER : character;
        })
        .join('');
}

/**
Tell whether a layout fix may rewrite SQL text: it holds no comment and no string that spans lines.
*/
export function canLayOut(source: string): boolean {
    return !listSqlTokens(source).some(
        ({ kind, start, end }) => COMMENT_TOKENS.has(kind) || source.slice(start, end).includes('\n'),
    );
}

/**
Write SQL text on one line: each run of white space outside tokens as one space, and none at the ends or inside the edge
of a bracket.
*/
export function joinSqlText(source: string): string {
    const covered = coverSqlTokens(source);
    let joined = '';
    let at = 0;
    for (const { index, 0: run } of covered.matchAll(WHITESPACE_RUN)) {
        joined += source.slice(at, index);
        at = index + run.length;
        const isEdge = index === 0 || at === covered.length || covered[index - 1] === '(' || covered[at] === ')';
        joined += isEdge ? '' : ' ';
    }
    return joined + source.slice(at);
}
