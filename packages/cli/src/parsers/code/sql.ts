import { remember } from '#cli/system/cache.ts';
import { isTable } from '#cli/system/tables.ts';
import type { Node, ParseResult } from '@pgsql/types';
import type { RunCache, TextRange } from '#cli/types/system.ts';
import { getPosition, replaceRanges } from '#cli/system/text/positions.ts';
import { POSTGRES_WORD, WORD_CHARACTER, IDENTIFIER_START, DOLLAR_TAG_BLOCKER } from '#cli/config/parsers/code.ts';

import type {
    Parsed,
    SqlFile,
    SqlToken,
    BlankedSql,
    MatchedToken,
    SqlStatement,
    SqlNodeFields,
    PostgresToken,
} from '#cli/types/parsers.ts';

async function parsePostgres(text: string): Promise<Parsed<ParseResult, { text: string; offset: number }>> {
    const { SqlError, parse: parseSql } = await import('libpg-query');
    try {
        return { value: await parseSql(text) };
    } catch (error) {
        if (!(error instanceof SqlError) || error.sqlDetails === undefined) throw error;
        return { error: { text: error.message, offset: error.sqlDetails.cursorPosition } };
    }
}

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

function buildReplacement(kind: SqlToken['kind'], text: string): string {
    if (kind === 'command') return ' '.repeat(text.length);
    if (text[1] === "'") return `''${' '.repeat(text.length - "''".length)}`;
    return text[1] === '"' ? ` ${text.slice(1)}` : `_${text.slice(1)}`;
}

function replacePsqlSyntax(text: string): BlankedSql {
    const variables: TextRange[] = [];
    const pieces: string[] = [];
    let offset = 0;
    for (const { start, end, kind } of listSqlTokens(text)) {
        if (!(kind === 'command' || kind === 'variable')) {
            continue;
        }

        pieces.push(text.slice(offset, start), buildReplacement(kind, text.slice(start, end)));
        if (kind === 'variable') variables.push({ start, end });
        offset = end;
    }
    pieces.push(text.slice(offset));
    return { text: pieces.join(''), variables };
}

function listSqlStatements(source: string, statements: NonNullable<ParseResult['stmts']>): SqlStatement[] {
    // A statement gives the location of its start and its length in bytes, and an absent one is 0.
    const starts = statements.map(({ stmt_location: location = 0 }) => location);
    const ends = statements.map(({ stmt_location: location = 0, stmt_len: length = 0 }) => location + length);
    const offsets = listTextOffsets(source, [...starts, ...ends]);
    return statements.flatMap((statement, index): SqlStatement[] => {
        if (statement.stmt === undefined) return [];
        const start = offsets[index] ?? 0;
        // A statement length of 0 means that the statement runs to the end of the text.
        const end =
            (statement.stmt_len ?? 0) === 0 ? source.length : (offsets[statements.length + index] ?? source.length);
        return Object.entries(statement.stmt).map(([kind, fields]) => ({ kind, fields, start, end })) as SqlStatement[];
    });
}

const PARSED_SQL_FILES = Symbol('parsed sql files');

function* walkSqlFields(table: object): Generator<[string, Record<string, unknown>]> {
    for (const [key, fields] of Object.entries(table)) {
        if (isTable(fields)) yield [key, fields];
        yield* walkSqlNodes(fields);
    }
}

export function findLineEnd(text: string, offset: number, stops: string): number {
    for (let at = offset; at < text.length; at += 1) if (stops.includes(text[at] ?? '')) return at;
    return text.length;
}

/**
List the offsets in a text of the locations that the parser gives in its bytes, in the order of the locations. One pass
over the text, in the order of its bytes, finds them all. An absent location, or one below zero that the parser does not
know, has no offset.
*/
export function listTextOffsets(text: string, locations: ReadonlyArray<number | undefined>): Array<number | undefined> {
    const bytes = Buffer.from(text, 'utf8');
    const offsets: Array<number | undefined> = locations.map(() => undefined);
    const located = locations.flatMap((location, index) =>
        location === undefined || location < 0 ? [] : [{ index, location }],
    );
    const sorted = located.toSorted((left, right) => left.location - right.location);
    let byteOffset = 0;
    let offset = 0;
    for (const { index, location } of sorted) {
        offset += bytes.subarray(byteOffset, location).toString('utf8').length;
        byteOffset = location;
        offsets[index] = offset;
    }
    return offsets;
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

export function listNodeFields<Kind extends keyof SqlNodeFields>(
    nodes: Node[] | undefined,
    kind: Kind,
): Array<SqlNodeFields[Kind]> {
    return (nodes ?? []).flatMap((node) => {
        const fields = Reflect.has(node, kind) ? (node as Record<Kind, SqlNodeFields[Kind]>)[kind] : undefined;
        return fields === undefined ? [] : [fields];
    });
}

/**
Walk every node below a value of a parse tree, depth first, as pairs of the node kind and its fields.
*/
export function* walkSqlNodes(value: unknown): Generator<[string, Record<string, unknown>]> {
    if (Array.isArray(value)) {
        for (const node of value) yield* walkSqlNodes(node);
    } else if (typeof value === 'object' && value !== null && !(value instanceof Date)) {
        yield* walkSqlFields(value);
    }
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

export function parseSqlFile(text: string, cache: RunCache): Promise<SqlFile> {
    return remember(cache, PARSED_SQL_FILES, text, async (): Promise<SqlFile> => {
        const { text: source, variables } = replacePsqlSyntax(text);
        if (source.trim() === '') return { source, variables, statements: [], error: undefined };
        const parsed = await parsePostgres(source);
        if ('error' in parsed) {
            const offset = [...source].slice(0, parsed.error.offset).join('').length;
            return {
                source,
                variables,
                statements: [],
                error: { text: parsed.error.text, ...getPosition(text, offset) },
            };
        }
        return {
            source,
            variables,
            statements: listSqlStatements(source, parsed.value.stmts ?? []),
            error: undefined,
        };
    });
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
