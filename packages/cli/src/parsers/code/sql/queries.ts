import { listSqlTokens } from '#cli/parsers/code/sql/tokens.ts';
import type { RunCache, TextRange } from '#cli/types/system.ts';
import { parseSqlFile } from '#cli/parsers/code/sql/statements.ts';
import { replaceRanges, listLineStarts } from '#cli/system/text/positions.ts';
import { parsePlpgsql, walkStatements } from '#cli/parsers/code/sql/plpgsql.ts';
import { listInputNames, getFunctionLanguage } from '#cli/parsers/code/sql/bodies.ts';

import type {
    SqlText,
    CodeBlock,
    LintQuery,
    MaskedBody,
    QuerySource,
    PlpgsqlQuery,
    SqlStatement,
    PlpgsqlFunction,
    PlpgsqlStatement,
} from '#cli/types/parsers/sql.ts';
import {
    LIST_COMMA,
    PARSE_MODES,
    TOKEN_INSIDE,
    WORD_CHARACTER,
    NOT_WHITE_SPACE,
    QUERY_SPACE_RUN,
    EXPRESSION_SELECT,
    PLPGSQL_CASE_LABEL,
    DISCARDED_QUERY_SHIFT,
    PLPGSQL_POSITIONAL_KINDS,
} from '#cli/config/parsers/sql.ts';

/**
PostgreSQL replaces each byte of a PL/pgSQL INTO clause with a space. Keep one
space per UTF-16 unit in the matched query so later offsets still index the file.
*/
function matchQuery(text: string, start: number, search: string): string | undefined {
    let query = '';
    let index = 0;
    const sample = text.slice(start, start + search.length);
    for (const character of sample) {
        if (search[index] === ' ') {
            const bytes = Buffer.byteLength(character);
            if (!search.startsWith(' '.repeat(bytes), index)) return undefined;
            query += ' '.repeat(character.length);
            index += bytes;
        } else {
            const expected = search.slice(index, index + character.length);
            if (expected.toLowerCase() !== character.toLowerCase()) return undefined;
            query += expected;
            index += character.length;
        }
        if (index === search.length) return query;
    }
    return undefined;
}

/**
List the source text that a lint query leaves blank, such as its INTO target: in each run of spaces of the query, the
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
Find a statement outside strings and comments. A PERFORM keeps the parser's SELECT at the shifted position.
*/
function findStatementQuery(
    { text, body, masked }: MaskedBody,
    from: number,
    source: QuerySource,
): SqlText | undefined {
    const end = body.start + body.text.length;
    for (let at = from; at < end; at += 1) {
        if (
            masked[at - body.start] === TOKEN_INSIDE ||
            (WORD_CHARACTER.test(text.charAt(at - 1)) && WORD_CHARACTER.test(text.charAt(at)))
        )
            continue;
        const query = matchQuery(text, at, source.search);
        if (query !== undefined) return { start: at + source.shift, text: source.shift === 0 ? query : source.text };
    }
    return undefined;
}

/**
Find the file offset where an expression starts, from an offset of the body: the first place outside strings and
comments where the body holds its text as whole words.
*/
function findExpressionStart({ text, body, masked }: MaskedBody, from: number, expression: string): number | undefined {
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
Place the SELECT before an expression so the expression keeps its original offset.
*/
function findQuery(body: MaskedBody, from: number, source: QuerySource): SqlText | undefined {
    if (source.search === '') return undefined;
    if (source.mode === PARSE_MODES.query) return findStatementQuery(body, from, source);
    const found = findExpressionStart(body, from, source.search);
    if (found === undefined) return undefined;
    const at = found + source.search.length - source.text.trimStart().length;
    return { start: at - EXPRESSION_SELECT.length, text: EXPRESSION_SELECT + source.text.trim() };
}

/**
A linter can only read an expression when its line has room for the SELECT prefix.
*/
function findLintQuery(body: MaskedBody, from: number, source: QuerySource): LintQuery | undefined {
    const query = findQuery(body, from, source);
    if (query === undefined) return undefined;
    const { start, text } = query;
    const isExpression = source.mode !== PARSE_MODES.query;
    const range = { start: isExpression ? start + EXPRESSION_SELECT.length : start, end: start + text.length };
    if (range.start === range.end || body.text.slice(start, range.start).includes('\n')) return undefined;
    return {
        names: source.names,
        start,
        text: `${text};`,
        source: range,
        positional: isExpression || source.positional,
        synthetic: isExpression || source.shift !== 0,
        blanked: isExpression ? [] : listBlankedRanges(body.text, start, text),
    };
}

/**
List the sources of a function in groups that the body holds in order: the initial value and the cursor query of each
variable, then the expressions of each statement. A positional query assigns its columns to scalar variables or
the function result in order. A generic RECORD takes its field names from the query.
*/
function groupQuerySources(
    { variables, body, records, names }: PlpgsqlFunction,
    purpose: 'lint' | 'dependencies',
): QuerySource[][] {
    const loops = new Set(
        walkStatements(body)
            .filter(({ kind }) => kind === 'fori')
            .flatMap(({ targets }) => targets),
    );
    const locals = new Set(names.filter((name) => !loops.has(name)));
    for (const variable of variables) locals.add(variable.name);
    const opening = variables.map(({ name: variable, line, initial, cursor }) => [
        ...(initial === undefined ? [] : [{ variable, text: initial, mode: PARSE_MODES.expression, line }]),
        ...(cursor === undefined ? [] : [{ text: cursor, mode: PARSE_MODES.query, line }]),
    ]);
    const groups: QuerySource[][] = opening.map((group) =>
        group.map((source) => ({ ...source, names: locals, search: source.text, shift: 0, positional: true })),
    );
    function visit(statements: PlpgsqlStatement[], scope: ReadonlySet<string>): void {
        for (const owner of statements) {
            const { kind, targets, sources, children, catches } = owner;
            // A numeric FOR declares its index only inside the loop. Neither bound can hold a second SELECT.
            if (kind === 'fori' && purpose === 'lint') {
                visit(children, new Set([...scope, ...targets]));
                continue;
            }
            const hasPositionalTarget =
                PLPGSQL_POSITIONAL_KINDS.has(kind) || (kind === 'execsql' && targets.length > 0);
            const isPositional = hasPositionalTarget && !targets.some((target) => records.includes(target));
            groups.push(
                sources.map((source) => {
                    const search =
                        kind === 'perform'
                            ? `PERFORM${source.text.slice('SELECT'.length)}`
                            : (source.assignment ?? source.text);
                    return {
                        ...source,
                        owner,
                        names: scope,
                        search,
                        shift: kind === 'perform' ? DISCARDED_QUERY_SHIFT : 0,
                        positional: isPositional,
                    };
                }),
            );
            visit(children, scope);
            for (const clause of catches) visit(clause.statements, scope);
        }
    }
    visit(body, locals);
    return groups;
}

/**
Keep a lint query unless it lands on another one, and return the query that the next source of its group follows. An
expression that lands on the expression before it, with only a comma between them, joins the SELECT of that one
instead, as the arguments of a RAISE do.
*/
function appendLintQuery(
    text: string,
    queries: LintQuery[],
    previous: LintQuery | undefined,
    query: LintQuery,
): LintQuery | undefined {
    const end = query.start + query.text.length;
    if (!queries.some((other) => other.start < end && query.start < other.start + other.text.length)) {
        queries.push(query);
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
Find the lint queries of a body, group by group. A source that the body does not hold as written is left out.
*/
function listPlpgsqlLintQueries(bodyText: MaskedBody, parsed: PlpgsqlFunction): LintQuery[] {
    const lineStarts = listLineStarts(
        bodyText.text,
        bodyText.body.start,
        bodyText.body.start + bodyText.body.text.length,
    );
    const queries: LintQuery[] = [];
    for (const group of groupQuerySources(parsed, 'lint')) {
        let previous: LintQuery | undefined;
        for (const source of group) {
            const from = Math.max(lineStarts[source.line - 1] ?? Infinity, previous?.source.end ?? 0);
            const query = findLintQuery(bodyText, from, source);
            previous = query === undefined ? previous : appendLintQuery(bodyText.text, queries, previous, query);
        }
    }
    return queries.toSorted((one, other) => one.start - other.start);
}

function maskFunctionBody(text: string, body: SqlText): MaskedBody {
    const insides = listSqlTokens(body.text).map(({ start, end }) => ({ start: start + 1, end }));
    const masked = replaceRanges(body.text, TOKEN_INSIDE.repeat(body.text.length), insides.toArray());
    return { text, body, masked };
}

function getWrittenSource(source: QuerySource): QuerySource {
    if (source.owner?.kind !== 'case') return source;
    const label = PLPGSQL_CASE_LABEL.exec(source.text)?.groups?.['label'];
    if (label === undefined) return source;
    return { ...source, text: label, search: label };
}

function getQueryBranches(parsed: PlpgsqlFunction): Map<PlpgsqlStatement, PlpgsqlQuery['guards']> {
    const branches = new Map<PlpgsqlStatement, PlpgsqlQuery['guards']>();
    function visit(statements: PlpgsqlStatement[], parents: PlpgsqlQuery['guards']): void {
        let guards = parents;
        for (const statement of statements) {
            branches.set(statement, guards);
            for (const [branch, block] of statement.blocks.entries()) visit(block, [...guards, { statement, branch }]);
            for (const clause of statement.catches) visit(clause.statements, guards);
            if (statement.kind === 'if' && statement.blocks.some((block) => block.at(-1)?.kind === 'return'))
                guards = [...guards, { statement, branch: 'after' }];
        }
    }
    visit(parsed.body, []);
    return branches;
}

/**
Each expression keeps the branch or loop that controls it. A missing position stays in
the list so an analysis can ask for evidence instead of treating an unread query as clean.
*/
export function listPlpgsqlQueries(text: string, body: SqlText, parsed: PlpgsqlFunction): PlpgsqlQuery[] {
    const branches = getQueryBranches(parsed);
    const contents = maskFunctionBody(text, body);
    const lines = listLineStarts(text, body.start, body.start + body.text.length);
    const ends = new Map<string, number>();
    const sources = groupQuerySources(parsed, 'dependencies')
        .flat()
        .map((source) => getWrittenSource(source));
    const queries = sources.map((source): PlpgsqlQuery => {
        const { owner, variable, search } = source;
        const from = Math.max(lines[source.line - 1] ?? Infinity, ends.get(search) ?? 0);
        const query = findQuery(contents, from, source);
        if (query !== undefined) ends.set(search, query.start + query.text.length);
        const target = owner?.kind === 'assign' ? owner.targets[0] : variable;
        return {
            source,
            statement: owner,
            query,
            target,
            guards: owner === undefined ? [] : (branches.get(owner) ?? []),
        };
    });
    return queries.toSorted((left, right) => (left.query?.start ?? Infinity) - (right.query?.start ?? Infinity));
}

/**
List the queries and the expressions of the body of a function or of a DO block as SQL at their file offsets, each ending with a semicolon so
that a linter reads them as separate statements. A PL/pgSQL query keeps its text with the INTO clause blanked. The
caller finds the body and passes it, so that a caller that reads the body too finds it once.
*/
export async function listLintQueries(
    text: string,
    statement: CodeBlock,
    body: SqlText,
    cache: RunCache,
): Promise<LintQuery[]> {
    const language = getFunctionLanguage(statement);
    if (language === 'sql') {
        const query = body.text.trimEnd();
        const source = { start: body.start, end: body.start + query.length };
        const written = query.endsWith(';') ? query : `${query};`;
        // The queries of a SQL function fill its result by position, or end unread.
        return [
            {
                names: listInputNames(statement),
                start: body.start,
                text: written,
                source,
                positional: true,
                synthetic: false,
                blanked: [],
            },
        ];
    }
    if (language !== 'plpgsql') return [];
    const parsed = await parsePlpgsql(text.slice(statement.start, statement.end), cache);
    if (parsed === undefined) return [];
    return listPlpgsqlLintQueries(maskFunctionBody(text, body), parsed);
}

/**
List the SQL statements of the body of a function, a procedure, or a DO block at their file offsets: the statements of a
SQL body, and the queries of a PL/pgSQL body. A lint query counts only where the body holds its text as written. The
parser places a PL/pgSQL expression behind a SELECT that the body does not hold, and a PERFORM as a SELECT one character
into its keyword, so neither counts.
*/
export async function listBodyStatements(
    text: string,
    statement: CodeBlock,
    body: SqlText,
    cache: RunCache,
): Promise<SqlStatement[]> {
    const queries = await listLintQueries(text, statement, body, cache);
    const parsed = await Promise.all(
        queries
            .filter(({ synthetic }) => !synthetic)
            .map(async ({ start, text: query }) => {
                const { statements } = await parseSqlFile(query, cache);
                return statements.map((each) => ({ ...each, start: start + each.start, end: start + each.end }));
            }),
    );
    return parsed.flat();
}
