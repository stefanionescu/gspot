import type { Node } from '@pgsql/types';
import type { RunCache } from '#cli/types/system.ts';
import { listLineStarts } from '#cli/system/text/positions.ts';
import { parsePlpgsql } from '#cli/parsers/code/sql/plpgsql.ts';
import { listPostgresTokens } from '#cli/parsers/code/sql/tokens.ts';
import { listPlpgsqlQueries } from '#cli/parsers/code/sql/queries.ts';
import { parseSqlFile, listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { DEPENDENCY_RULES } from '#cli/config/configurations/postgres/dependencies.ts';
import { findStandardBody, getFunctionLanguage } from '#cli/parsers/code/sql/bodies.ts';
import { RAISE_EXCEPTION_LEVEL } from '#cli/config/configurations/postgres/functions.ts';
import { rememberRow } from '#cli/configurations/database/postgres/checks/dependencies/fields.ts';
import { findSqlBody, getSqlValue, mapSqlSource, getSqlArgument } from '#cli/parsers/code/sql/values.ts';
import { copyDependencyState } from '#cli/configurations/database/postgres/checks/dependencies/transactions.ts';
import { matchArguments, getArgumentType } from '#cli/configurations/database/postgres/checks/dependencies/calls.ts';

import {
    getBranch,
    listLoopValues,
    recordCondition,
} from '#cli/configurations/database/postgres/checks/dependencies/conditions.ts';
import type {
    CodeBlock,
    SqlSource,
    SqlCommand,
    PlpgsqlQuery,
    SqlStatement,
    PlpgsqlStatement,
} from '#cli/types/parsers/sql.ts';
import {
    requestEvidence,
    reportDependency,
    describeDeclaration,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import type {
    RoutineBody,
    SqlArgument,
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
    if (statement.kind !== 'SelectStmt') return undefined;
    return listNodeFields(statement.fields.targetList, 'ResTarget')[0]?.val;
}

function rememberValue(context: QueryContext, expression: Node | undefined, target: string): void {
    if (context.caller.trigger !== undefined) rememberRow(context, expression, target);
    const value = expression === undefined ? undefined : getSqlArgument(expression, context.source, context.values);
    if (value === undefined) context.values.delete(target);
    else context.values.set(target, value);
    context.variables.set(target, getArgumentType(expression, context));
}

async function checkDynamicCommand(
    context: QueryContext,
    expression: Node | undefined,
    procedural: PlpgsqlQuery,
): Promise<void> {
    const { statement } = procedural;
    const command = getSqlValue(expression, context.source, context.values);
    if (command !== undefined) {
        const rows = new Map(context.rows);
        for (const [index, using] of (statement?.sources.slice(1) ?? []).entries()) {
            const name = using.text.trim().toLowerCase();
            if (name === 'new' || name === 'old') rows.set(`$${String(index + 1)}`, name);
        }
        await checkSqlCommand({ ...context, rows }, { command });
        return;
    }
    const name = statement?.dynamic?.trim().toLowerCase();
    if (context.mode === 'body' && context.caller.routine?.returns === 'trigger') return;
    if (name !== undefined && context.mode === 'body') {
        const parameters = context.caller.routine?.parameters ?? [];
        if (parameters.some((parameter) => parameter.name === name)) return;
        if (
            procedural.guards.some(
                (guard) => guard.statement.kind === 'foreach_a' && guard.statement.targets.includes(name),
            )
        )
            return;
    }
    if (name !== undefined && context.values.get(name) === null) return;
    requestEvidence(context, context.source.origin(0), 'Test the SQL built by EXECUTE with the runtime identifiers.');
}

async function visitQuery(context: QueryContext, step: DependencyStep, procedural?: PlpgsqlQuery): Promise<void> {
    const { statement, source } = step;
    const nested = { ...context, source };
    const expression = getExpression(statement);
    if (procedural !== undefined && expression !== undefined) recordCondition(nested, expression, procedural);
    if (procedural?.target !== undefined) rememberValue(nested, expression, procedural.target);
    if (context.mode !== 'helper' || procedural === undefined) await context.run(nested, step);
    if (procedural !== undefined && procedural.statement?.dynamic === procedural.source.text)
        await checkDynamicCommand(nested, expression, procedural);
    context.search = nested.search;
}

function catchAction(block: PlpgsqlStatement): 'undo' | 'unclear' | undefined {
    if (block.catches.length === 0) return undefined;
    const last = block.children.findLast((statement) => statement.line > 0);
    if (last?.kind !== 'raise' || last.raiseLevel !== RAISE_EXCEPTION_LEVEL) return undefined;
    const caught = block.catches.find((clause) =>
        clause.conditions.some((name) => name === 'others' || name === 'raise_exception' || name === 'P0001'),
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
    const guards = query.procedural?.guards ?? [];
    const branch = getBranch(guards, context);
    if (branch === false) return;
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
    const body = findSqlBody(source, block);
    if (body === undefined) return routine;
    if (language === 'sql') routine.queries.push({ command: body });
    if (language !== 'plpgsql') return routine;
    const parsed = await parsePlpgsql(source.text.slice(block.start, block.end), cache);
    if (parsed === undefined) return { ...routine, queries: [{ command: body, unread: true }] };
    const queries = listPlpgsqlQueries(body.text, { text: body.text, start: 0 }, parsed).map((each) =>
        buildRoutineQuery(body, each),
    );
    return { ...routine, queries, parsed };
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
        if (block !== undefined && block !== previous) {
            const action = catchAction(block);
            if (action === 'undo') before = copyDependencyState(trace.state);
            if (action === 'unclear')
                requestEvidence(
                    context,
                    query.command.origin(0),
                    'Verify whether the exception handler restores these statements.',
                );
        }
        previous = block;
        await checkRoutineQuery(context, query);
    }
    if (before !== undefined) trace.state = before;
}

export function getRoutineContext(context: QueryContext, routine: SqlDeclaration): QueryContext {
    const variables = new Map<string, string>();
    for (const [index, parameter] of routine.parameters.entries()) {
        variables.set(`$${String(index + 1)}`, parameter.type);
        if (parameter.name !== undefined) variables.set(parameter.name, parameter.type);
    }
    const search = routine.search === undefined ? context.search : routine.search;
    const caller = { routine, name: describeDeclaration(routine), id: String(routine.id) };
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
        depth: context.depth + 1,
    };
}

/**
Only a helper that actually executes text can make a quoted argument a SQL dependency.
The routine's dynamic statements choose which parameters to expand and in what order.
*/
export async function checkSqlArguments(
    context: QueryContext,
    declaration: SqlDeclaration,
    args: SqlArgument[],
): Promise<void> {
    const { trace } = context;
    const { body, parameters } = declaration;
    if (
        body === undefined ||
        trace.running.has(declaration.id) ||
        !body.queries.some((query) => query.procedural?.statement?.dynamic !== undefined)
    )
        return;
    const callee = getRoutineContext(context, declaration);
    const { indices } = matchArguments(parameters, args)!;
    for (const [index, arg] of args.entries()) {
        if (arg.node === undefined) continue;
        const value = getSqlArgument(arg.node, context.source, context.values);
        const parameter = indices[index]!;
        const name = parameters[parameter]?.name ?? `$${String(parameter + 1)}`;
        if (value !== undefined) {
            callee.values.set(name, value);
            callee.values.set(`$${String(parameter + 1)}`, value);
        } else if (arg.type === 'null') callee.values.set(name,null);
    }
    trace.running.add(declaration.id);
    const caller = { ...context.caller, name: `${context.caller.name} through ${callee.caller.name}` };
    try {
        await checkRoutineQueries({ ...callee, caller, mode: 'helper' }, body);
    } finally {
        trace.running.delete(declaration.id);
    }
}
