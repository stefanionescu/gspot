import { remember } from '#cli/system/cache.ts';
import { isTable } from '#cli/system/tables.ts';
import { plpgsqlResultSchema } from '#cli/schemas/parsers.ts';
import type { RunCache, TextRange } from '#cli/types/system.ts';
import { blankText, replaceRanges } from '#cli/system/text/positions.ts';
import { listSqlTokens, findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';

import type {
    PlacedQuery,
    SqlStatement,
    PlpgsqlCatch,
    BodyStatement,
    PlpgsqlFunction,
    PlpgsqlVariable,
    PlpgsqlStatement,
} from '#cli/types/parsers.ts';
import {
    NOT_WHITE_SPACE,
    QUERY_SPACE_RUN,
    BARE_BLOCK_LINE,
    ASSIGNMENT_TARGET,
    DISCARDED_QUERY_WORD,
    PLPGSQL_QUERY_FIELDS,
    DISCARDED_QUERY_SHIFT,
    PLPGSQL_FILLING_KINDS,
    PLPGSQL_DYNAMIC_FIELDS,
    PLPGSQL_NUMBERED_READS,
    PLPGSQL_VARIABLE_KINDS,
    PLPGSQL_STATEMENT_PREFIX,
    PLPGSQL_IMPLICIT_VARIABLES,
} from '#cli/config/parsers/code.ts';

type StatementNode = { kind: string; fields: Record<string, unknown> };

const PARSED_PLPGSQL = Symbol('parsed plpgsql functions');

function readExpression(value: unknown): string | undefined {
    const expression = isTable(value) ? value['PLpgSQL_expr'] : undefined;
    return isTable(expression) && typeof expression['query'] === 'string' ? expression['query'] : undefined;
}

function readStatementNode(value: unknown): StatementNode | undefined {
    if (!isTable(value)) return undefined;
    const [entry, ...rest] = Object.entries(value);
    if (entry === undefined || rest.length > 0) return undefined;
    const [key, fields] = entry;
    return key.startsWith(PLPGSQL_STATEMENT_PREFIX) && isTable(fields)
        ? { kind: key.slice(PLPGSQL_STATEMENT_PREFIX.length), fields }
        : undefined;
}

function readDatumNames(value: unknown): string[] {
    if (!isTable(value)) return [];
    return Object.values(value).flatMap((datum) => {
        if (!isTable(datum)) return [];
        const fields = datum['fields'];
        if (Array.isArray(fields))
            return fields.flatMap((field) =>
                isTable(field) && typeof field['name'] === 'string' ? [field['name']] : [],
            );
        return typeof datum['refname'] === 'string' ? [datum['refname']] : [];
    });
}

function readNumber(value: unknown): number | undefined {
    return typeof value === 'number' ? value : undefined;
}

function listChildNodes(value: unknown): unknown[] {
    if (Array.isArray(value)) return value;
    return isTable(value) ? Object.values(value) : [];
}

/**
List the variables that GET DIAGNOSTICS fills, which its status fields name by number.
*/
function listStatusTargets(fields: Record<string, unknown>, names: readonly string[]): string[] {
    return listChildNodes(fields['diag_items']).flatMap((field) => {
        const status = isTable(field) ? field['PLpgSQL_diag_item'] : undefined;
        const target = isTable(status) ? readNumber(status['target']) : undefined;
        return target === undefined ? [] : [names[target] ?? ''];
    });
}

function listTargets(kind: string, fields: Record<string, unknown>, names: readonly string[]): string[] {
    const varno = readNumber(fields['varno']);
    const numbered = (kind === 'assign' || kind === 'foreach_a') && varno !== undefined ? [names[varno] ?? ''] : [];
    return [
        ...readDatumNames(fields['target']),
        ...readDatumNames(fields['var']),
        ...numbered,
        ...listStatusTargets(fields, names),
    ].filter((target) => target !== '');
}

/**
List the variables that a cursor statement or a RETURN of one variable reads: they name it by number, outside any
expression.
*/
function listNumberedReads(fields: Record<string, unknown>, names: readonly string[]): string[] {
    return PLPGSQL_NUMBERED_READS.flatMap((field) => {
        const read = readNumber(fields[field]);
        return read === undefined ? [] : [names[read] ?? ''];
    });
}

function listStatements(value: unknown, names: readonly string[]): PlpgsqlStatement[] {
    const nodes = Array.isArray(value) ? value : [];
    return nodes.flatMap((node) => {
        const statement = readStatementNode(node);
        return statement === undefined ? [] : [buildStatement(statement, names)];
    });
}

function readCatches(value: unknown, names: readonly string[]): PlpgsqlCatch[] {
    const block = isTable(value) ? value['PLpgSQL_exception_block'] : undefined;
    const catches = isTable(block) && Array.isArray(block['exc_list']) ? block['exc_list'] : [];
    return catches.flatMap((entry) => {
        const clause = isTable(entry) ? entry['PLpgSQL_exception'] : undefined;
        if (!isTable(clause)) return [];
        const conditions = Array.isArray(clause['conditions']) ? clause['conditions'] : [];
        const statements = listStatements(clause['action'], names);
        return [
            {
                conditions: conditions.flatMap((condition) => {
                    const fields = isTable(condition) ? condition['PLpgSQL_condition'] : undefined;
                    return isTable(fields) && typeof fields['condname'] === 'string' ? [fields['condname']] : [];
                }),
                line: statements[0]?.line ?? 0,
                statements,
            },
        ];
    });
}

function visitFields(value: unknown, statement: PlpgsqlStatement, names: readonly string[]): void {
    const expression = readExpression(value);
    if (expression !== undefined) {
        statement.expressions.push(expression);
        return;
    }
    const child = readStatementNode(value);
    if (child !== undefined) {
        statement.children.push(buildStatement(child, names));
        return;
    }
    // A list of statements is one branch or body, such as the THEN or the ELSE of an IF, and stays one block.
    if (Array.isArray(value) && value.some((node) => readStatementNode(node) !== undefined)) {
        const block = listStatements(value, names);
        statement.blocks.push(block);
        statement.children.push(...block);
        return;
    }
    for (const node of listChildNodes(value)) visitFields(node, statement, names);
}

function buildStatement({ kind, fields }: StatementNode, names: readonly string[]): PlpgsqlStatement {
    const statement: PlpgsqlStatement = {
        kind,
        line: readNumber(fields['lineno']) ?? 0,
        expressions: [],
        targets: listTargets(kind, fields, names),
        query: readExpression(fields[PLPGSQL_QUERY_FIELDS[kind] ?? '']),
        dynamic: readExpression(fields[PLPGSQL_DYNAMIC_FIELDS[kind] ?? '']),
        raiseLevel: kind === 'raise' ? readNumber(fields['elog_level']) : undefined,
        stacked: fields['is_stacked'] === true,
        children: [],
        blocks: [],
        catches: [],
    };
    for (const [key, value] of Object.entries(fields)) {
        if (key === 'exceptions') statement.catches.push(...readCatches(value, names));
        else visitFields(value, statement, names);
    }
    statement.expressions.push(...listNumberedReads(fields, names));
    // An assignment expression carries its target, such as `total := total + 1`; only the value reads variables.
    if (kind === 'assign')
        statement.expressions = statement.expressions.map((text) => text.replace(ASSIGNMENT_TARGET, ''));
    return statement;
}

function listVariables(datums: ReadonlyArray<Record<string, unknown>>, body: PlpgsqlStatement[]): PlpgsqlVariable[] {
    const loopVariables = new Set(
        walkStatements(body)
            .filter(({ kind }) => kind === 'fori')
            .flatMap(({ targets, line }) => targets.map((target) => `${target} ${String(line)}`)),
    );
    return datums.flatMap((datum) => {
        const [entry] = Object.entries(datum);
        if (entry === undefined || !PLPGSQL_VARIABLE_KINDS.has(entry[0]) || !isTable(entry[1])) return [];
        const { refname: name, lineno: line, isconst, default_val: initial } = entry[1];
        if (typeof name !== 'string' || typeof line !== 'number' || PLPGSQL_IMPLICIT_VARIABLES.has(name)) return [];
        if (loopVariables.has(`${name} ${String(line)}`)) return [];
        return [{ name, line, constant: isconst === true, initial: readExpression(initial) }];
    });
}

function listLineStarts(text: string, body: BodyStatement): number[] {
    const starts = [body.start];
    const end = body.start + body.text.length;
    for (let at = text.indexOf('\n', body.start); at !== -1 && at < end; at = text.indexOf('\n', at + 1))
        starts.push(at + 1);
    return starts;
}

function matchesQuery(text: string, start: number, query: string, skipped: number): boolean {
    for (let index = skipped; index < query.length; index += 1) {
        const character = query[index] ?? '';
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
Find the file offset where the query of a statement starts, from the line where the statement starts.
*/
function findQueryStart(
    text: string,
    body: BodyStatement,
    from: number,
    statement: PlpgsqlStatement,
): number | undefined {
    const { query = '' } = statement;
    const isDiscarded = statement.kind === 'perform';
    const end = body.start + body.text.length;
    for (let at = from; at < end; at += 1) {
        if (isDiscarded && !DISCARDED_QUERY_WORD.test(text.slice(at, at + 'PERFORM '.length))) continue;
        const start = isDiscarded ? at + DISCARDED_QUERY_SHIFT : at;
        if (matchesQuery(text, start, query, isDiscarded ? 'SELECT'.length : 0)) return start;
    }
    return undefined;
}

/**
Visit every statement of a body, nested blocks and exception catches included.
*/
export function* walkStatements(statements: readonly PlpgsqlStatement[]): Generator<PlpgsqlStatement> {
    for (const statement of statements) {
        yield statement;
        yield* walkStatements(statement.children);
        for (const clause of statement.catches) yield* walkStatements(clause.statements);
    }
}

export function readFunctionLanguage(statement: SqlStatement<'CreateFunctionStmt'>): string | undefined {
    const option = listNodeFields(statement.fields.options, 'DefElem').find(({ defname }) => defname === 'language');
    return findNodeFields(option?.arg, 'String')?.sval?.toLowerCase();
}

/**
Find the dollar-quoted body of a function in the file text, so that its lines keep their file positions.
*/
export function findFunctionBody(
    text: string,
    statement: SqlStatement<'CreateFunctionStmt'>,
): BodyStatement | undefined {
    const option = listNodeFields(statement.fields.options, 'DefElem').find(({ defname }) => defname === 'as');
    const [source] = listNodeFields(findNodeFields(option?.arg, 'List')?.items, 'String');
    if (source?.sval === undefined) return undefined;
    const statementText = text.slice(statement.start, statement.end);
    for (const { start, end, kind } of listSqlTokens(statementText)) {
        if (kind !== 'dollar') continue;
        const tagLength = statementText.indexOf('$', start + 1) - start + 1;
        const inner = statementText.slice(start + tagLength, end - tagLength);
        if (inner === source.sval) return { start: statement.start + start + tagLength, text: inner };
    }
    return undefined;
}

export function parsePlpgsql(text: string, cache: RunCache): Promise<PlpgsqlFunction | undefined> {
    return remember(cache, PARSED_PLPGSQL, text, async (): Promise<PlpgsqlFunction | undefined> => {
        const { parsePlPgSQL } = await import('libpg-query');
        let result: unknown;
        try {
            result = await parsePlPgSQL(text);
        } catch (error) {
            // The parser throws a plain Error for a body that Postgres refuses.
            if (!(error instanceof Error)) throw error;
            return undefined;
        }
        const parsed = plpgsqlResultSchema.safeParse(result);
        const [parsedFunction] = parsed.success ? parsed.data.plpgsql_funcs : [];
        if (parsedFunction === undefined) return undefined;
        const { datums, action } = parsedFunction.PLpgSQL_function;
        const names = datums.map((datum) => readDatumNames(datum)[0] ?? '');
        const block = readStatementNode(action);
        // The parser appends a RETURN without a line to every body; the source holds no such statement.
        const body = block === undefined ? [] : buildStatement(block, names).children.filter(({ line }) => line > 0);
        return { variables: listVariables(datums, body), body };
    });
}

/**
List the SQL statements of a function body at their file offsets. A PL/pgSQL statement keeps only its query, with the
INTO clause blanked, and each one ends with a semicolon so that a linter reads them as separate statements.
*/
export async function listBodyStatements(
    text: string,
    statement: SqlStatement<'CreateFunctionStmt'>,
    cache: RunCache,
): Promise<PlacedQuery[]> {
    const body = findFunctionBody(text, statement);
    if (body === undefined) return [];
    const language = readFunctionLanguage(statement);
    if (language === 'sql') {
        const query = body.text.trimEnd();
        // The queries of a SQL function fill its result by position, or end unread.
        return [{ start: body.start, text: query.endsWith(';') ? query : `${query};`, fills: true, blanked: [] }];
    }
    if (language !== 'plpgsql') return [];
    const parsed = await parsePlpgsql(text.slice(statement.start, statement.end), cache);
    if (parsed === undefined) return [];
    const lineStarts = listLineStarts(text, body);
    return walkStatements(parsed.body)
        .flatMap((child): PlacedQuery[] => {
            const { query, kind, targets, line } = child;
            const from = lineStarts[line - 1];
            const start =
                from === undefined || query === undefined ? undefined : findQueryStart(text, body, from, child);
            if (start === undefined || query === undefined) return [];
            const isFills = PLPGSQL_FILLING_KINDS.has(kind) || (kind === 'execsql' && targets.length > 0);
            return [{ start, text: `${query};`, fills: isFills, blanked: listBlankedRanges(text, start, query) }];
        })
        .toArray();
}

/**
Count the code lines of a function body: lines that hold code, other than a bare DECLARE, BEGIN, or END.
*/
export function countFunctionCodeLines(body: string): number {
    const comments = listSqlTokens(body)
        .filter(({ kind }) => kind === 'line-comment' || kind === 'block-comment')
        .toArray();
    return replaceRanges(body, blankText(body), comments)
        .split('\n')
        .filter((line) => line.trim() !== '' && !BARE_BLOCK_LINE.test(line.trim())).length;
}
