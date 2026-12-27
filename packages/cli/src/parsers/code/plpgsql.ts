import { remember } from '#cli/system/cache.ts';
import type { RunCache } from '#cli/types/system.ts';
import { isTable, findValueAt } from '#cli/system/tables.ts';
import { plpgsqlResultSchema } from '#cli/schemas/parsers.ts';
import { replaceRanges } from '#cli/system/text/positions.ts';
import { listSqlTokens, listNodeFields } from '#cli/parsers/code/sql.ts';

import type {
    CodeBlock,
    PlpgsqlCatch,
    BodyStatement,
    StatementNode,
    PlpgsqlFunction,
    PlpgsqlVariable,
    PlpgsqlStatement,
} from '#cli/types/parsers.ts';
import {
    ARRAY_RETURN,
    RECORD_TYPE_NAME,
    ARRAY_DECLARATION,
    ASSIGNMENT_TARGET,
    ARRAY_PARSE_ERRORS,
    PLPGSQL_QUERY_FIELDS,
    PLPGSQL_DYNAMIC_FIELDS,
    PLPGSQL_NUMBERED_READS,
    PLPGSQL_VARIABLE_KINDS,
    PLPGSQL_STATEMENT_PREFIX,
    PLPGSQL_IMPLICIT_VARIABLES,
} from '#cli/config/parsers/code.ts';

/**
Without a database the PL/pgSQL parser treats a named composite array as a record. A built-in scalar array
lets it parse RETURN and INTO. Only replace the type name so the query text and its positions stay intact.
*/
function replaceArrayTypes(text: string, pattern: RegExp): string {
    const tokens = listSqlTokens(text).toArray();
    const masked = replaceRanges(text, ' '.repeat(text.length), tokens);
    const characters = text.split('');
    for (const match of masked.matchAll(pattern)) {
        const [, type = ''] = match;
        const start = match.index + match[0].lastIndexOf(type);
        characters.splice(start, type.length, ...'int'.padEnd(type.length));
    }
    return characters.join('');
}

function buildArraySource(text: string): string {
    const header = replaceArrayTypes(text, ARRAY_RETURN);
    let copy = header;
    for (const { kind, start, end } of listSqlTokens(header)) {
        if (kind !== 'dollar') continue;
        const tag = header.indexOf('$', start + 1) - start + 1;
        const code = header.slice(start + tag, end - tag);
        const replaced = replaceArrayTypes(code, ARRAY_DECLARATION);
        copy = copy.slice(0, start + tag) + replaced + copy.slice(end - tag);
    }
    return copy;
}

const PARSED_PLPGSQL = Symbol('parsed plpgsql functions');

function getExpression(value: unknown): { text: string; mode: number } | undefined {
    const query = findValueAt(value, ['PLpgSQL_expr', 'query']);
    if (typeof query !== 'string') return undefined;
    const mode = findValueAt(value, ['PLpgSQL_expr', 'parseMode']);
    return { text: query, mode: typeof mode === 'number' ? mode : 0 };
}

/**
Read the kind and the fields of a node of the parse tree, a table with one key.
*/
function getNodeEntry(value: unknown): [string, unknown] | undefined {
    if (!isTable(value)) return undefined;
    const [entry, ...rest]: Array<[string, unknown]> = Object.entries(value);
    return rest.length === 0 ? entry : undefined;
}

function getStatementNode(value: unknown): StatementNode | undefined {
    const entry = getNodeEntry(value);
    if (entry?.[0].startsWith(PLPGSQL_STATEMENT_PREFIX) !== true) return undefined;
    const [key, fields] = entry;
    if (!isTable(fields)) return undefined;
    return { kind: key.slice(PLPGSQL_STATEMENT_PREFIX.length), fields };
}

function listDatumNames(value: unknown): string[] {
    if (!isTable(value)) return [];
    const datums: unknown[] = Object.values(value);
    return datums.flatMap((datum) => {
        const fields = findValueAt(datum, ['fields']);
        if (Array.isArray(fields))
            return fields.flatMap((field) => {
                const name = findValueAt(field, ['name']);
                return typeof name === 'string' ? [name] : [];
            });
        const name = findValueAt(datum, ['refname']);
        return typeof name === 'string' ? [name] : [];
    });
}

function listChildNodes(value: unknown): unknown[] {
    if (Array.isArray(value)) return value;
    return isTable(value) ? Object.values(value) : [];
}

/**
List the variables that GET DIAGNOSTICS fills, which its status fields name by number.
*/
function listStatusTargets(fields: object, names: readonly string[]): string[] {
    return listChildNodes(findValueAt(fields, ['diag_items'])).flatMap((field) => {
        const target = findValueAt(field, ['PLpgSQL_diag_item', 'target']);
        return typeof target === 'number' ? [names[target] ?? ''] : [];
    });
}

function listTargets(kind: string, fields: object, names: readonly string[]): string[] {
    const varno = findValueAt(fields, ['varno']);
    const numbered =
        (kind === 'assign' || kind === 'foreach_a') && typeof varno === 'number' ? [names[varno] ?? ''] : [];
    return [
        ...listDatumNames(findValueAt(fields, ['target'])),
        ...listDatumNames(findValueAt(fields, ['var'])),
        ...numbered,
        ...listStatusTargets(fields, names),
    ].filter((target) => target !== '');
}

/**
List the variables that a cursor statement or a RETURN of one variable reads: they name it by number, outside any
expression.
*/
function listNumberedReads(fields: object, names: readonly string[]): string[] {
    return PLPGSQL_NUMBERED_READS.flatMap((field) => {
        const read = findValueAt(fields, [field]);
        return typeof read === 'number' ? [names[read] ?? ''] : [];
    });
}

function listStatements(value: unknown, names: readonly string[]): PlpgsqlStatement[] {
    const nodes = Array.isArray(value) ? value : [];
    return nodes.flatMap((node) => {
        const statement = getStatementNode(node);
        return statement === undefined ? [] : [buildStatement(statement, names)];
    });
}

function listCatches(value: unknown, names: readonly string[]): PlpgsqlCatch[] {
    const exceptions = findValueAt(value, ['PLpgSQL_exception_block', 'exc_list']);
    const catches = Array.isArray(exceptions) ? exceptions : [];
    return catches.flatMap((entry) => {
        const clause = findValueAt(entry, ['PLpgSQL_exception']);
        if (!isTable(clause)) return [];
        const conditions = findValueAt(clause, ['conditions']);
        const statements = listStatements(findValueAt(clause, ['action']), names);
        return [
            {
                conditions: (Array.isArray(conditions) ? conditions : []).flatMap((condition) => {
                    const name = findValueAt(condition, ['PLpgSQL_condition', 'condname']);
                    return typeof name === 'string' ? [name] : [];
                }),
                line: statements[0]?.line ?? 0,
                statements,
            },
        ];
    });
}

function addExpression(statement: PlpgsqlStatement, expression: { text: string; mode: number }, line: number): void {
    // The assignment target locates the expression, but only its right side reads values.
    const assignment = statement.kind === 'assign' ? expression.text : undefined;
    const text = assignment?.replace(ASSIGNMENT_TARGET, '') ?? expression.text;
    statement.expressions.push(text);
    statement.sources.push({ text, mode: expression.mode, line, ...(assignment !== undefined && { assignment }) });
}

// An expression inherits the nearest line number, such as the line of its ELSIF branch.
function visitFields(value: unknown, statement: PlpgsqlStatement, names: readonly string[], line: number): void {
    const expression = getExpression(value);
    if (expression !== undefined) {
        addExpression(statement, expression, line);
        return;
    }
    const child = getStatementNode(value);
    if (child !== undefined) {
        statement.children.push(buildStatement(child, names));
        return;
    }
    // A list of statements is one branch or body, such as the THEN or the ELSE of an IF, and stays one block.
    if (Array.isArray(value) && value.some((node) => getStatementNode(node) !== undefined)) {
        const block = listStatements(value, names);
        statement.blocks.push(block);
        statement.children.push(...block);
        return;
    }
    const lineNumber = findValueAt(value, ['lineno']);
    const inner = typeof lineNumber === 'number' ? lineNumber : line;
    for (const node of listChildNodes(value)) visitFields(node, statement, names, inner);
}

/**
Read the fields of a statement that hold one value: its line, the variables it fills, its query, and its RAISE level.
*/
function createStatement(kind: string, fields: object, names: readonly string[]): PlpgsqlStatement {
    const line = findValueAt(fields, ['lineno']);
    const raiseLevel = findValueAt(fields, ['elog_level']);
    return {
        kind,
        line: typeof line === 'number' ? line : 0,
        expressions: [],
        sources: [],
        targets: listTargets(kind, fields, names),
        query: getExpression(findValueAt(fields, [PLPGSQL_QUERY_FIELDS[kind] ?? '']))?.text,
        dynamic: getExpression(findValueAt(fields, [PLPGSQL_DYNAMIC_FIELDS[kind] ?? '']))?.text,
        raiseLevel: kind === 'raise' && typeof raiseLevel === 'number' ? raiseLevel : undefined,
        stacked: findValueAt(fields, ['is_stacked']) === true,
        children: [],
        blocks: [],
        catches: [],
    };
}

function buildStatement({ kind, fields }: StatementNode, names: readonly string[]): PlpgsqlStatement {
    const statement = createStatement(kind, fields, names);
    const entries: Array<[string, unknown]> = Object.entries(fields);
    for (const [key, value] of entries) {
        if (key === 'exceptions') statement.catches.push(...listCatches(value, names));
        else visitFields(value, statement, names, statement.line);
    }
    statement.expressions.push(...listNumberedReads(fields, names));
    return statement;
}

/**
Read a variable that the function declares, or nothing for another datum, such as a row or an implicit variable.
*/
function readVariable(datum: Record<string, unknown>): PlpgsqlVariable | undefined {
    const [entry] = Object.entries(datum);
    if (entry === undefined || !PLPGSQL_VARIABLE_KINDS.has(entry[0])) return undefined;
    const [, variable] = entry;
    const name = findValueAt(variable, ['refname']);
    const line = findValueAt(variable, ['lineno']);
    if (typeof name !== 'string' || typeof line !== 'number' || PLPGSQL_IMPLICIT_VARIABLES.has(name)) return undefined;
    return {
        name,
        line,
        constant: findValueAt(variable, ['isconst']) === true,
        initial: getExpression(findValueAt(variable, ['default_val']))?.text,
        cursor: getExpression(findValueAt(variable, ['cursor_explicit_expr']))?.text,
    };
}

function listVariables(datums: ReadonlyArray<Record<string, unknown>>, body: PlpgsqlStatement[]): PlpgsqlVariable[] {
    const loopVariables = new Set(
        walkStatements(body)
            .filter(({ kind }) => kind === 'fori')
            .flatMap(({ targets, line }) => targets.map((target) => JSON.stringify([target, line]))),
    );
    return datums.flatMap((datum) => {
        const variable = readVariable(datum);
        if (variable === undefined || loopVariables.has(JSON.stringify([variable.name, variable.line]))) return [];
        return [variable];
    });
}

/**
Get the body of a function or of a DO block as its parse tree holds it. A function keeps it in a list, and a DO block
as one string.
*/
function getBodySource(statement: CodeBlock): string | undefined {
    const body = listNodeFields(
        statement.kind === 'DoStmt' ? statement.fields.args : statement.fields.options,
        'DefElem',
    ).find(({ defname }) => defname === 'as')?.arg;
    if (body === undefined) return undefined;
    const [listed] = listNodeFields('List' in body ? body.List.items : undefined, 'String');
    return ('String' in body ? body.String.sval : undefined) ?? listed?.sval;
}

async function parseBlock(text: string): Promise<unknown> {
    const { parsePlPgSQL } = await import('libpg-query');
    try {
        return await parsePlPgSQL(text);
    } catch (error) {
        // The parser throws a plain Error for a body that Postgres refuses, and a subclass for a fault.
        if (!(error instanceof Error) || error.constructor !== Error) throw error;
        if (!ARRAY_PARSE_ERRORS.has(error.message)) return undefined;
        const copy = buildArraySource(text);
        return copy === text ? undefined : parseBlock(copy);
    }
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

/**
Get the language of a function or of a DO block. A DO block without one is PL/pgSQL.
*/
export function getFunctionLanguage(statement: CodeBlock): string | undefined {
    const argument = listNodeFields(
        statement.kind === 'DoStmt' ? statement.fields.args : statement.fields.options,
        'DefElem',
    ).find(({ defname }) => defname === 'language')?.arg;
    const language = argument !== undefined && 'String' in argument ? argument.String.sval?.toLowerCase() : undefined;
    return language ?? (statement.kind === 'DoStmt' ? 'plpgsql' : undefined);
}

/**
Find the dollar-quoted body of a function or of a DO block in the file text, so that its lines keep their file
positions.
*/
export function findFunctionBody(text: string, statement: CodeBlock): BodyStatement | undefined {
    const source = getBodySource(statement);
    const statementText = text.slice(statement.start, statement.end);
    for (const { start, end, kind } of listSqlTokens(statementText)) {
        if (kind !== 'dollar') continue;
        const tagLength = statementText.indexOf('$', start + 1) - start + 1;
        const inner = statementText.slice(start + tagLength, end - tagLength);
        if (inner === source) return { start: statement.start + start + tagLength, text: inner };
    }
    return undefined;
}

export function parsePlpgsql(text: string, cache: RunCache): Promise<PlpgsqlFunction | undefined> {
    return remember(cache, PARSED_PLPGSQL, text, async (): Promise<PlpgsqlFunction | undefined> => {
        const result = await parseBlock(text);
        if (result === undefined) return undefined;
        const [parsedFunction] = plpgsqlResultSchema.parse(result).plpgsql_funcs;
        if (parsedFunction === undefined) return undefined;
        const { datums, action } = parsedFunction.PLpgSQL_function;
        const names = datums.map((datum) => listDatumNames(datum)[0] ?? '');
        const block = getStatementNode(action);
        // The parser appends a RETURN without a line to every body; the source holds no such statement.
        const body = block === undefined ? [] : buildStatement(block, names).children.filter(({ line }) => line > 0);
        return {
            variables: listVariables(datums, body),
            body,
            names: datums.flatMap((datum) => listDatumNames(datum)),
            records: datums.flatMap((datum) => {
                const typeName = findValueAt(datum, ['PLpgSQL_rec', 'datatype', 'PLpgSQL_type', 'typname']);
                const name = findValueAt(datum, ['PLpgSQL_rec', 'refname']);
                return typeName === RECORD_TYPE_NAME && typeof name === 'string' ? [name] : [];
            }),
        };
    });
}
