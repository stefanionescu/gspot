import { remember } from '#cli/system/cache.ts';
import { isTable } from '#cli/system/tables.ts';
import type { Node, ParseResult } from '@pgsql/types';
import { getPosition } from '#cli/system/text/positions.ts';
import type { Parsed } from '#cli/types/parsers/formats.ts';
import { listSqlTokens } from '#cli/parsers/code/sql/tokens.ts';
import type { RunCache, TextRange } from '#cli/types/system.ts';
import type { SqlFile, SqlToken, BlankedSql, SqlStatement, SqlNodeFields } from '#cli/types/parsers/sql.ts';

async function parsePostgres(text: string): Promise<Parsed<ParseResult, { text: string; offset: number }>> {
    const { SqlError, parse: parseSql } = await import('libpg-query');
    try {
        return { value: await parseSql(text) };
    } catch (error) {
        if (!(error instanceof SqlError) || error.sqlDetails === undefined) throw error;
        return { error: { text: error.message, offset: error.sqlDetails.cursorPosition } };
    }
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
