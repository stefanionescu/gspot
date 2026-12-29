import type { Node } from '@pgsql/types';
import type { RunCache } from '#cli/types/system.ts';
import { listLineStarts } from '#cli/system/text/positions.ts';
import { parsePlpgsql } from '#cli/parsers/code/sql/plpgsql.ts';
import { listPostgresTokens } from '#cli/parsers/code/sql/tokens.ts';
import { listPlpgsqlQueries } from '#cli/parsers/code/sql/queries.ts';
import { parseSqlFile, listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { DEPENDENCY_RULES } from '#cli/config/configurations/postgres/dependencies.ts';
import { RAISE_EXCEPTION_LEVEL } from '#cli/config/configurations/postgres/functions.ts';
import { setRowAlias } from '#cli/configurations/database/postgres/checks/dependencies/fields.ts';
import { getArgumentType } from '#cli/configurations/database/postgres/checks/dependencies/calls.ts';
import { findQuotedBody, findStandardBody, getFunctionLanguage } from '#cli/parsers/code/sql/bodies.ts';
import { copyDependencyState } from '#cli/configurations/database/postgres/checks/dependencies/transactions.ts';

import {
    getBranch,
    listLoopValues,
    recordCondition,
} from '#cli/configurations/database/postgres/checks/dependencies/conditions.ts';
import {
    requestEvidence,
    reportDependency,
    formatDeclaration,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import {
    getSqlValue,
    mapSqlSource,
    getSqlArgument,
    findUnknownValue,
    getCommandParameter,
} from '#cli/parsers/code/sql/values.ts';
import type {
    CodeBlock,
    SqlSource,
    SqlCommand,
    PlpgsqlQuery,
    SqlStatement,
    PlpgsqlStatement,
} from '#cli/types/parsers/sql.ts';
import type {
    RoutineBody,
    QueryContext,
    RoutineQuery,
    DependencyStep,
    SqlDeclaration,
} from '#cli/types/configurations/postgres/dependencies.ts';

function buildRoutineQuery(body: SqlCommand, procedural: PlpgsqlQuery): RoutineQuery {
    const { query } = procedural;
    if (query === undefined) {
        const offset = listLineStarts(body.text)[procedural.source.line - 1] ?? 0;
        return {
            procedural,
            unread: true,
            command: { text: procedural.source.text, origin: () => body.origin(offset) },
        };
    }
    return {
        procedural,
        command: { text: query.text, origin: (index) => body.origin(Math.max(0, query.start + index)) },
    };
}

function getExpression(statement: SqlStatement): Node | undefined {
    if (statement.kind !== 'SelectStmt' || statement.fields.targetList?.length !== 1) return undefined;
    return listNodeFields(statement.fields.targetList, 'ResTarget')[0]?.val;
}

function setVariable(context: QueryContext, expression: Node | undefined, target: string): void {
    if (context.caller.trigger !== undefined) setRowAlias(context, expression, target);
    const value = expression === undefined ? undefined : getSqlArgument(expression, context.source, context.values);
    if (value === undefined) context.values.delete(target);
    else context.values.set(target, value);
    context.variables.set(target, getArgumentType(expression, context));
}

function getUsingRows(context: QueryContext, query: PlpgsqlQuery) {
    const rows = new Map(context.rows);
    const usingValues = query.statement?.sources.slice(1) ?? [];
    for (const [index, using] of usingValues.entries()) {
        const name = using.text.trim().toLowerCase();
        if (name === 'new' || name === 'old') rows.set(`$${String(index + 1)}`, name);
    }
    return rows;
}

function isRoutineInput(query: PlpgsqlQuery, routine: SqlDeclaration, name: string): boolean {
    if (routine.parameters.some((parameter) => parameter.name === name)) return true;
    if (routine.parameters.some((_, index) => name === `$${String(index + 1)}`)) return true;
    return query.guards.some(({ statement }) => statement.kind === 'foreach_a' && statement.targets.includes(name));
}

function isCommandDeferred(context: QueryContext, query: PlpgsqlQuery, node: Node | undefined): boolean {
    const expression = query.statement?.dynamic;
    if (expression === undefined) return false;
    const name = expression.trim().toLowerCase();
    if (context.values.get(name) === null) return true;
    const { routine } = context.caller;
    if (context.mode !== 'body' || routine === undefined) return false;
    if (routine.returns === 'trigger') return true;
    return isRoutineInput(query, routine, getCommandParameter(node) ?? name);
}

async function checkDynamicCommand(
    context: QueryContext,
    expression: Node | undefined,
    query: PlpgsqlQuery,
): Promise<void> {
    const command = getSqlValue(expression, context.source, context.values);
    if (command !== undefined) {
        const rows = getUsingRows(context, query);
        let { mode } = context;
        if (mode === 'helper') mode = context.caller.routine === undefined ? 'statement' : 'body';
        await checkSqlCommand({ ...context, mode, rows }, { command });
        return;
    }
    if (context.mode === 'helper' && context.caller.routine !== undefined) return;
    if (isCommandDeferred(context, query, expression)) return;
    reportUnknownCommand(context, expression);
}

function reportUnknownCommand(context: QueryContext, expression: Node | undefined): void {
    const origin = findUnknownValue(expression, context.values) ?? context.source.origin(0);
    const name = context.callee?.name ?? context.caller.name;
    const caller = context.callee === undefined ? context.caller : { ...context.caller, id: context.callee.id };
    requestEvidence(
        { ...context, caller },
        origin,
        `Test the SQL built by EXECUTE in ${name} with the runtime identifiers.`,
    );
}

function setReturnExpression(
    context: QueryContext,
    query: RoutineQuery,
    source: SqlSource,
    statements: SqlStatement[],
): void {
    const routine = context.caller.routine;
    if (routine?.returns !== 'text' || context.mode !== 'body') return;
    const body = routine.body;
    if (body?.queries.length !== 1 || body.queries[0] !== query) return;
    const expression = getReturnExpression(statements, query);
    if (expression !== undefined) body.result = { expression, source };
}

function getReturnExpression(statements: SqlStatement[], query: RoutineQuery): Node | undefined {
    if (query.procedural !== undefined && query.procedural.statement?.kind !== 'return') return undefined;
    const [statement] = statements;
    if (statements.length !== 1 || statement?.kind !== 'SelectStmt') return undefined;
    if (
        ['fromClause', 'whereClause', 'limitCount', 'limitOffset', 'havingClause', 'withClause'].some((key) =>
            Object.hasOwn(statement.fields, key),
        )
    )
        return undefined;
    return getExpression(statement);
}

function getExceptionSnapshot(context: QueryContext, block: PlpgsqlStatement, query: RoutineQuery) {
    const action = getExceptionEffect(block);
    if (action === 'undo') return copyDependencyState(context.trace.state);
    if (action === 'unclear')
        requestEvidence(
            context,
            query.command.origin(0),
            'Verify whether the exception handler restores these statements.',
        );
    return undefined;
}

async function visitQuery(context: QueryContext, step: DependencyStep, procedural?: PlpgsqlQuery): Promise<void> {
    const nested = { ...context, source: step.source };
    const expression = getExpression(step.statement);
    if (procedural !== undefined && expression !== undefined) recordCondition(nested, expression, procedural);
    if (procedural?.target !== undefined) setVariable(nested, expression, procedural.target);
    await context.run(nested, step);
    if (procedural !== undefined && procedural.statement?.dynamic === procedural.source.text)
        await checkDynamicCommand(nested, expression, procedural);
    context.search = nested.search;
}

function getExceptionEffect(block: PlpgsqlStatement): 'undo' | 'unclear' | undefined {
    if (block.catches.length === 0) return undefined;
    const last = block.children.findLast((statement) => statement.line > 0);
    if (last?.kind !== 'raise' || last.raiseLevel !== RAISE_EXCEPTION_LEVEL) return undefined;
    const caught = block.catches.find((clause) =>
        clause.conditions.some((name) => ['others', 'raise_exception', 'P0001'].includes(name)),
    );
    if (caught === undefined || caught.statements.some((statement) => statement.kind === 'raise')) return 'unclear';
    return 'undo';
}

function getProtectedBlock(query: RoutineQuery, body: RoutineBody): PlpgsqlStatement | undefined {
    const guards = query.procedural?.guards ?? [];
    const block = guards.findLast((guard) => guard.statement.catches.length > 0)?.statement;
    return block ?? body.parsed?.block;
}

async function checkRoutineQuery(context: QueryContext, query: RoutineQuery): Promise<void> {
    if (context.mode === 'helper' && query.unread === true) return;
    const guards = query.procedural?.guards ?? [];
    const branch = getBranch(query.procedural, context);
    if (branch === undefined) return;
    const loop = listLoopValues(guards, context);
    if (loop === undefined) {
        await checkSqlCommand({ ...context, ...branch }, query);
        return;
    }
    for (const value of loop.values) {
        const values = new Map(context.values).set(loop.name, value);
        await checkSqlCommand({ ...context, ...branch, values }, query);
    }
}

export function getDependencyStep(source: SqlSource, statement: SqlStatement): DependencyStep {
    const text = source.text.slice(statement.start, statement.end);
    const first = listPostgresTokens(text)[0]?.start ?? 0;
    return { statement, source, origin: source.origin(statement.start + first) };
}

export async function parseRoutineBody(source: SqlSource, block: CodeBlock, cache: RunCache): Promise<RoutineBody> {
    const routine: RoutineBody = { source, block, queries: [] };
    const language = getFunctionLanguage(block);
    if (block.kind === 'CreateFunctionStmt' && block.fields.sql_body !== undefined) {
        // Standard SQL lives in the outer parse tree. Its offsets already point into the file.
        routine.standard = findStandardBody({ text: source.text, source: source.text }, block);
        return routine;
    }
    const body = findQuotedBody(source, block);
    if (body === undefined) return routine;
    if (language === 'sql') routine.queries.push({ command: body });
    if (language !== 'plpgsql') return routine;
    const parsed = await parsePlpgsql(source.text.slice(block.start, block.end), cache);
    if (parsed === undefined) return { ...routine, queries: [{ command: body, unread: true }] };
    const queries = listPlpgsqlQueries(body.text, { text: body.text, start: 0 }, parsed).map((each) =>
        buildRoutineQuery(body, each),
    );
    const isDynamic = queries.some((query) => query.procedural?.statement?.dynamic !== undefined);
    return { ...routine, queries, parsed, dynamic: isDynamic };
}

export async function checkSqlCommand(context: QueryContext, query: RoutineQuery): Promise<void> {
    const { command, procedural } = query;
    const { cache, cancelSignal } = context.trace.session;
    cancelSignal?.throwIfAborted();
    if (query.unread === true) {
        requestEvidence(
            context,
            command.origin(0),
            'Check the procedural expression whose source position is unknown.',
        );
        return;
    }
    const parsed = await parseSqlFile(command.text, cache);
    if (parsed.error !== undefined) {
        const { line, column } = parsed.error;
        const offset = (listLineStarts(command.text)[line - 1] ?? 0) + column - 1;
        if (procedural === undefined) {
            reportDependency(
                context,
                command.origin(offset),
                context.mode === 'job' ? DEPENDENCY_RULES.job : DEPENDENCY_RULES.input,
                { target: 'SQL', message: 'invalid SQL. Check the command at this position.' },
            );
        } else {
            requestEvidence(
                context,
                command.origin(offset),
                'Check the procedural expression with its runtime variables.',
            );
        }
        return;
    }
    const source = mapSqlSource(command, parsed);
    setReturnExpression(context, query, source, parsed.statements);
    for (const statement of parsed.statements) {
        await visitQuery(context, getDependencyStep(source, statement), procedural);
    }
}

export async function checkRoutineQueries(context: QueryContext, body: RoutineBody): Promise<void> {
    const { trace } = context;
    let previous: PlpgsqlStatement | undefined;
    let before: typeof trace.state | undefined;
    for (const query of body.queries) {
        const block = getProtectedBlock(query, body);
        if (previous !== block && before !== undefined) {
            trace.state = before;
            before = undefined;
        }
        if (block !== undefined && block !== previous) before = getExceptionSnapshot(context, block, query);
        previous = block;
        await checkRoutineQuery(context, query);
    }
    if (before !== undefined) trace.state = before;
}

export function getRoutineContext(context: QueryContext, routine: SqlDeclaration): QueryContext {
    const variables = new Map<string, string>();
    const names = routine.body?.parsed?.names ?? [];
    for (const name of names) variables.set(name, '?');
    for (const [index, parameter] of routine.parameters.entries()) {
        variables.set(`$${String(index + 1)}`, parameter.type);
        if (parameter.name !== undefined) variables.set(parameter.name, parameter.type);
    }
    const search = routine.search === undefined ? context.search : routine.search;
    const caller = { routine, name: formatDeclaration(routine), id: String(routine.id) };
    return {
        ...context,
        caller,
        variables,
        search,
        mode: 'body',
        values: new Map(),
        predicates: new Map(),
        transitions: new Map(),
        bounds: new Map(),
        rows: new Map(),
    };
}
