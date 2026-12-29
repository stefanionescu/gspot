import { replaceRanges } from '#cli/system/text/positions.ts';
import type { SqlToken, MatchedToken, PostgresToken } from '#cli/types/parsers/sql.ts';
import { POSTGRES_WORD, WORD_CHARACTER, IDENTIFIER_START, DOLLAR_TAG_BLOCKER } from '#cli/config/parsers/sql.ts';

function findDoubledQuoteEnd(text: string, offset: number, quote: string): number {
    for (let at = offset; at < text.length; at += 1) {
        if (text[at] !== quote) continue;
        if (text[at + 1] === quote) at += 1;
        else return at + 1;
    }
    return text.length;
}

function findEscapedStringEnd(text: string, offset: number): number {
    for (let at = offset; at < text.length; at += 1) {
        const char = text[at];
        if (char === '\\' || (char === "'" && text[at + 1] === "'")) at += 1;
        else if (char === "'") return at + 1;
    }
    return text.length;
}

function findIdentifierEnd(text: string, offset: number): number {
    if (!IDENTIFIER_START.test(text[offset] ?? '')) return offset;
    let end = offset + 1;
    while (WORD_CHARACTER.test(text[end] ?? '')) end += 1;
    return end;
}

function findVariableEnd(text: string, offset: number): number {
    const quote = text[offset + 1];
    const isQuoted = quote === "'" || quote === '"';
    const start = offset + (isQuoted ? ":'".length : 1);
    const end = findIdentifierEnd(text, start);
    if (end === start) return -1;
    if (!isQuoted) return end;
    return text[end] === quote ? end + 1 : -1;
}

function matchDollarTag(text: string, offset: number): MatchedToken | undefined {
    if (DOLLAR_TAG_BLOCKER.test(text[offset - 1] ?? '')) return undefined;
    const end = findIdentifierEnd(text, offset + 1);
    return text[end] === '$' ? { end: end + 1, kind: 'dollar' } : undefined;
}

function matchColonToken(text: string, offset: number, brackets: number): MatchedToken | undefined {
    if (text[offset + 1] === ':') return { end: offset + '::'.length, kind: 'other' };
    // A colon in an array slice separates its bounds, as in items[1:limit_value].
    if (brackets > 0) return undefined;
    const end = findVariableEnd(text, offset);
    return end === -1 ? undefined : { end, kind: 'variable' };
}

function findBlockCommentEnd(text: string, offset: number): number {
    let depth = 1;
    for (let at = offset; at < text.length; at += 1) {
        const pair = text.slice(at, at + '/*'.length);
        if (pair === '/*') {
            depth += 1;
            at += 1;
        } else if (pair === '*/') {
            depth -= 1;
            at += 1;
            if (depth === 0) return at + 1;
        }
    }
    return text.length;
}

function findTokenEnd(text: string, offset: number, token: MatchedToken): number {
    if (token.kind === 'block-comment') return findBlockCommentEnd(text, token.end);
    if (token.kind !== 'dollar') return token.end;
    const tag = text.slice(offset, token.end);
    const close = text.indexOf(tag, token.end);
    return close === -1 ? text.length : close + tag.length;
}

export function findLineEnd(text: string, offset: number, stops: string): number {
    for (let at = offset; at < text.length; at += 1) if (stops.includes(text[at] ?? '')) return at;
    return text.length;
}

/**
Read the spelling of a token from the source. The scan binding can truncate a long quoted literal when it
serializes the token list. The parse tree still supplies every reference and its byte location.
*/
export function listPostgresTokens(text: string): PostgresToken[] {
    const words: PostgresToken[] = [];
    let offset = 0;
    let location = 0;
    const append = (start: number, end: number) => {
        location += Buffer.byteLength(text.slice(offset, start));
        words.push({ start, end, location, text: text.slice(start, end) });
        offset = start;
    };
    let from = 0;
    for (const { start, end, kind } of listSqlTokens(text)) {
        for (const match of text.slice(from, start).matchAll(POSTGRES_WORD))
            append(from + match.index, from + match.index + match[0].length);
        if (kind !== 'line-comment' && kind !== 'block-comment' && kind !== 'command') append(start, end);
        from = end;
    }
    for (const match of text.slice(from).matchAll(POSTGRES_WORD))
        append(from + match.index, from + match.index + match[0].length);
    return words;
}

/**
Find the bracket that closes the one at an offset of masked SQL text, or -1 when none does.
*/
export function findClosingBracket(masked: string, open: number): number {
    let depth = 0;
    for (const [index, character] of masked.slice(open).split('').entries()) {
        if (character === '(') depth += 1;
        else if (character === ')') depth -= 1;
        if (depth === 0) return open + index;
    }
    return -1;
}

const TOKEN_MATCHERS: Record<string, (text: string, at: number, brackets: number) => MatchedToken | undefined> = {
    '-': (text, at) => {
        return text[at + 1] === '-' ? { end: findLineEnd(text, at, '\n'), kind: 'line-comment' } : undefined;
    },
    '/': (text, at) => {
        return text[at + 1] === '*' ? { end: at + '/*'.length, kind: 'block-comment' } : undefined;
    },
    E: (text, offset) =>
        text[offset + 1] !== "'" || WORD_CHARACTER.test(text[offset - 1] ?? '')
            ? undefined
            : { end: findEscapedStringEnd(text, offset + "E'".length), kind: 'other' },
    "'": (text, at) => ({ end: findDoubledQuoteEnd(text, at + 1, "'"), kind: 'other' }),
    '"': (text, at) => ({ end: findDoubledQuoteEnd(text, at + 1, '"'), kind: 'other' }),
    $: matchDollarTag,
    '\\': (text, at) => {
        return { end: findLineEnd(text, at, '\r\n'), kind: 'command' };
    },
    ':': matchColonToken,
};

/**
Read SQL strings, comments, and client syntax without interpreting quoted bodies as source.
*/
export function* listSqlTokens(text: string): Generator<SqlToken> {
    let at = 0;
    let brackets = 0;
    while (at < text.length) {
        if (text[at] === '[') brackets += 1;
        else if (text[at] === ']' && brackets > 0) brackets -= 1;
        const character = text.charAt(at);
        const matched = TOKEN_MATCHERS[character === 'e' ? 'E' : character]?.(text, at, brackets);
        if (matched === undefined) {
            at += 1;
            continue;
        }
        const end = findTokenEnd(text, at, matched);
        yield { start: at, end, kind: matched.kind };
        at = end;
    }
}

/**
A space separates words. An underscore keeps a quoted value together when the layout checks split words.
*/
export function maskSqlTokens(
    text: string,
    filler: ' ' | '_' = ' ',
    tokens: readonly SqlToken[] = listSqlTokens(text).toArray(),
): string {
    const end = tokens.at(-1)?.end;
    if (end === undefined) return text;
    return replaceRanges(text, filler.repeat(end), tokens);
}
