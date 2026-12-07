import { replaceRanges } from '#cli/system/text/positions.ts';
import type { RunCache, TextRange } from '#cli/types/system.ts';
import { parseSqlFile, listSqlTokens } from '#cli/parsers/code/sql.ts';
import { parsePlpgsql, walkStatements, getFunctionLanguage } from '#cli/parsers/code/plpgsql.ts';

import type {
    BodyText,
    CodeBlock,
    BodySource,
    PlacedQuery,
    SqlStatement,
    BodyStatement,
    PlpgsqlFunction,
} from '#cli/types/parsers.ts';
import {
    LIST_COMMA,
    PARSE_MODES,
    TOKEN_INSIDE,
    WORD_CHARACTER,
    NOT_WHITE_SPACE,
    QUERY_SPACE_RUN,
    ASSIGNMENT_TARGET,
    EXPRESSION_SELECT,
    DISCARDED_QUERY_SHIFT,
    PLPGSQL_FILLING_KINDS,
} from '#cli/config/parsers/code.ts';

function listLineStarts(text: string, body: BodyStatement): number[] {
    const starts = [body.start];
    const end = body.start + body.text.length;
    for (let at = text.indexOf('\n', body.start); at !== -1 && at < end; at = text.indexOf('\n', at + 1))
        starts.push(at + 1);
    return starts;
}

function isQueryAt(text: string, start: number, query: string): boolean {
    for (const [index, character] of query.split('').entries()) {
        // The parser blanks an INTO clause of the query, so a blank matches any source character.
        if (character === ' ') continue;
        if ((text[start + index] ?? '').toLowerCase() !== character.toLowerCase()) return false;
    }
    return true;
}

/**
List the source text that a placed query leaves blank, such as its INTO target: in each run of spaces of the query, the
range from the first to the last source character that is not white space.
*/
function listBlankedRanges(text: string, start: number, query: string): TextRange[] {
    return query
        .matchAll(QUERY_SPACE_RUN)
        .flatMap(({ index, 0: run }) => {
            const source = text.slice(start + index, start + index + run.length);
            const first = source.search(NOT_WHITE_SPACE);
            if (first === -1) return [];
            return [{ start: start + index + first, end: start + index + source.trimEnd().length }];
        })
        .toArray();
}

/**
Find the file offset where the body holds the text of a query, from an offset of the body, outside strings and
comments.
*/
function findQueryStart({ text, body, masked }: BodyText, from: number, search: string): number | undefined {
    const end = body.start + body.text.length;
    for (let at = from; at < end; at += 1) {
        if (
            masked[at - body.start] === TOKEN_INSIDE ||
            (WORD_CHARACTER.test(text.charAt(at - 1)) && WORD_CHARACTER.test(text.charAt(at)))
        )
            continue;
        if (isQueryAt(text, at, search)) return at;
    }
    return undefined;
}

/**
Find the file offset where an expression starts, from an offset of the body: the first place outside strings and
comments where the body holds its text as whole words.
*/
function findExpressionStart({ text, body, masked }: BodyText, from: number, expression: string): number | undefined {
    const end = body.start + body.text.length;
    for (let at = text.indexOf(expression, from); at !== -1 && at < end; at = text.indexOf(expression, at + 1)) {
        const expressionEnd = at + expression.length;
        const isWord =
            !(WORD_CHARACTER.test(text.charAt(at - 1)) && WORD_CHARACTER.test(text.charAt(at))) &&
            !(WORD_CHARACTER.test(text.charAt(expressionEnd - 1)) && WORD_CHARACTER.test(text.charAt(expressionEnd)));
        if (isWord && masked[at - body.start] !== TOKEN_INSIDE) return at;
    }
    return undefined;
}

/**
Write a source as SQL at its place. A query stands as it is. An expression, or the value of an assignment, becomes a
SELECT whose keyword takes the columns before it, so a linter reads the expression at its own line and column. An
expression with no room for that keyword on its line is left out.
*/
function placeSource(text: string, found: number, source: BodySource): PlacedQuery | undefined {
    const { fills } = source;
    if (source.mode === PARSE_MODES.query) {
        const range = { start: found, end: found + source.text.length };
        const blanked = listBlankedRanges(text, found, source.text);
        return { start: found, text: `${source.text};`, source: range, fills, blanked };
    }
    const value = source.mode === PARSE_MODES.assignment ? source.text.replace(ASSIGNMENT_TARGET, '') : source.text;
    const expression = value.trim();
    const at = found + source.text.length - value.trimStart().length;
    const start = at - EXPRESSION_SELECT.length;
    if (expression === '' || text.slice(start, at).includes('\n')) return undefined;
    const range = { start: at, end: at + expression.length };
    return { start, text: `${EXPRESSION_SELECT}${expression};`, source: range, fills: true, blanked: [] };
}

/**
List the sources of a function in groups that the body holds in order: the initial value and the cursor query of each
variable, then the expressions of each statement. A query fills by position when it fills scalar variables or the
function result. A generic RECORD takes the names of its query, so a query that fills one does not.
*/
function listSourceGroups({ variables, body, records }: PlpgsqlFunction): BodySource[][] {
    const opening = variables.map(({ line, initial, cursor }) => [
        ...(initial === undefined ? [] : [{ text: initial, mode: PARSE_MODES.expression, line }]),
        ...(cursor === undefined ? [] : [{ text: cursor, mode: PARSE_MODES.query, line }]),
    ]);
    const ran = walkStatements(body).map(({ kind, targets, sources }) => {
        // The bounds of a numeric FOR stand too close to each other to take a SELECT each.
        if (kind === 'fori') return [];
        const isPositional = PLPGSQL_FILLING_KINDS.has(kind) || (kind === 'execsql' && targets.length > 0);
        const isFills = isPositional && !targets.some((target) => records.includes(target));
        return sources.map((source) => {
            const search = kind === 'perform' ? `PERFORM${source.text.slice('SELECT'.length)}` : source.text;
            return { ...source, search, shift: kind === 'perform' ? DISCARDED_QUERY_SHIFT : 0, fills: isFills };
        });
    });
    return [
        ...opening.map((group) => group.map((source) => ({ ...source, search: source.text, shift: 0, fills: true }))),
        ...ran,
    ];
}

/**
Find a source in the body, from the line of its part and from the end of the source before it, and write it as SQL.
*/
function placeNext(bodyText: BodyText, from: number, source: BodySource): PlacedQuery | undefined {
    const found =
        source.mode === PARSE_MODES.query
            ? findQueryStart(bodyText, from, source.search)
            : findExpressionStart(bodyText, from, source.text);
    if (found === undefined) return undefined;
    return placeSource(bodyText.text, found + source.shift, source);
}

/**
Keep a placed query unless it lands on another one, and return the query that the next source of its group follows. An
expression that lands on the expression before it, with only a comma between them, joins the SELECT of that one
instead, as the arguments of a RAISE do.
*/
function keepPlaced(
    text: string,
    placed: PlacedQuery[],
    previous: PlacedQuery | undefined,
    query: PlacedQuery,
): PlacedQuery | undefined {
    const end = query.start + query.text.length;
    if (!placed.some((other) => other.start < end && query.start < other.start + other.text.length)) {
        placed.push(query);
        return query;
    }
    if (previous === undefined || previous.start === previous.source.start) return previous;
    if (LIST_COMMA.test(text.slice(previous.source.end, query.source.start))) {
        previous.text = `${EXPRESSION_SELECT}${text.slice(previous.source.start, query.source.end)};`;
        previous.source.end = query.source.end;
    }
    return previous;
}

/**
Place the sources of a body, group by group. A source that the body does not hold as written is left out.
*/
function placeSources(bodyText: BodyText, parsed: PlpgsqlFunction): PlacedQuery[] {
    const lineStarts = listLineStarts(bodyText.text, bodyText.body);
    const placed: PlacedQuery[] = [];
    for (const group of listSourceGroups(parsed)) {
        let previous: PlacedQuery | undefined;
        for (const source of group) {
            const from = Math.max(lineStarts[source.line - 1] ?? Infinity, previous?.source.end ?? 0);
            const query = placeNext(bodyText, from, source);
            previous = query === undefined ? previous : keepPlaced(bodyText.text, placed, previous, query);
        }
    }
    return placed.toSorted((one, other) => one.start - other.start);
}

/**
List the queries and the expressions of the body of a function or of a DO block as SQL at their file offsets, each ending with a semicolon so
that a linter reads them as separate statements. A PL/pgSQL query keeps its text with the INTO clause blanked. The
caller finds the body and passes it, so that a caller that reads the body too finds it once.
*/
export async function listPlacedQueries(
    text: string,
    statement: CodeBlock,
    body: BodyStatement,
    cache: RunCache,
): Promise<PlacedQuery[]> {
    const language = getFunctionLanguage(statement);
    if (language === 'sql') {
        const query = body.text.trimEnd();
        const source = { start: body.start, end: body.start + query.length };
        const written = query.endsWith(';') ? query : `${query};`;
        // The queries of a SQL function fill its result by position, or end unread.
        return [{ start: body.start, text: written, source, fills: true, blanked: [] }];
    }
    if (language !== 'plpgsql') return [];
    const parsed = await parsePlpgsql(text.slice(statement.start, statement.end), cache);
    if (parsed === undefined) return [];
    const insides = listSqlTokens(body.text).map(({ start, end }) => ({ start: start + 1, end }));
    const masked = replaceRanges(body.text, TOKEN_INSIDE.repeat(body.text.length), insides.toArray());
    return placeSources({ text, body, masked }, parsed);
}

/**
List the SQL statements of the body of a function, a procedure, or a DO block at their file offsets: the statements of a
SQL body, and the queries of a PL/pgSQL body. A placed query counts only where the body holds its text as written. The
parser places a PL/pgSQL expression behind a SELECT that the body does not hold, and a PERFORM as a SELECT one character
into its keyword, so neither counts.
*/
export async function listBodyStatements(
    text: string,
    statement: CodeBlock,
    body: BodyStatement,
    cache: RunCache,
): Promise<SqlStatement[]> {
    const queries = await listPlacedQueries(text, statement, body, cache);
    const parsed = await Promise.all(
        queries
            .filter(({ start, text: query, source }) => isQueryAt(text, start, query.slice(0, source.end - start)))
            .map(async ({ start, text: query }) => {
                const { statements } = await parseSqlFile(query, cache);
                return statements.map((each) => ({ ...each, start: start + each.start, end: start + each.end }));
            }),
    );
    return parsed.flat();
}
