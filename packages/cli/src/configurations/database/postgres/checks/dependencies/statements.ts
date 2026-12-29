import { findValueAt } from '#cli/system/tables.ts';
import { walkStatements } from '#cli/parsers/code/sql/plpgsql.ts';
import { listSqlUses } from '#cli/parsers/code/sql/references.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { queueEffects } from '#cli/configurations/database/postgres/checks/dependencies/writes.ts';
import { applyJobCall } from '#cli/configurations/database/postgres/checks/dependencies/registrations.ts';
import { getSqlName, getRelationName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { listInactiveFields } from '#cli/configurations/database/postgres/checks/dependencies/conditions.ts';
import type { SqlUse, SqlOrigin, SqlStatement, SqlNodeFields, RelationScope } from '#cli/types/parsers/sql.ts';

import {
    getArgumentValues,
    listCallArguments,
} from '#cli/configurations/database/postgres/checks/dependencies/calls.ts';
import {
    checkSqlCommand,
    getRoutineContext,
    checkRoutineQueries,
} from '#cli/configurations/database/postgres/checks/dependencies/bodies.ts';
import {
    getCallContext,
    checkJsonField,
    listArgumentRows,
    checkTriggerField,
} from '#cli/configurations/database/postgres/checks/dependencies/fields.ts';
import {
    buildLookup,
    checkLookup,
    getRoutineType,
    matchDependency,
    requestEvidence,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import type {
    SqlMatch,
    SqlTarget,
    SqlLookup,
    RoutineCall,
    RoutineBody,
    SqlArgument,
    QueryContext,
    SqlDeclaration,
} from '#cli/types/configurations/postgres/dependencies.ts';

function getWriter(context: QueryContext): number | undefined {
    if (context.mode === 'trigger') return context.caller.trigger?.id;
    if (context.mode === 'body') return context.caller.routine?.id;
    return undefined;
}

function hasExit(context: QueryContext): boolean {
    const parsed = context.caller.routine?.body?.parsed;
    const statements = walkStatements(parsed?.body ?? []);
    return statements.some(
        (statement) =>
            statement.kind === 'if' &&
            statement.children.some((child) => child.kind === 'return' || child.kind === 'exit'),
    );
}

function checkRecursion(context: QueryContext, lookup: SqlLookup): void {
    const { arguments: callArguments = [] } = lookup.target;
    const steps = new Set(
        callArguments.map((argument) => findValueAt(argument.node, ['A_Expr', 'name', 0, 'String', 'sval'])),
    );
    const message = [
        steps.has('+')
            ? 'Test that the increasing argument reaches its last value.'
            : 'Show how the position advances or the input shrinks.',
        steps.has('-')
            ? 'Check the final decrement and exhausted input.'
            : 'Verify a decreasing bound for each repeated call.',
        hasExit(context)
            ? 'Run the stopping branch at the boundary.'
            : 'Show the stopping case and test it at the boundary.',
    ];
    requestEvidence(context, lookup.origin, `Direct recursion in ${lookup.target.name}. ${message.join(' ')}`);
}

function recordCall(context: QueryContext, lookup: SqlLookup, match: SqlMatch): void {
    const { trace, condition, changed } = context;
    const { state } = trace;
    const from = getWriter(context);
    const to = match.declaration?.id;
    if (from === undefined) {
        if (to !== undefined && context.mode !== 'job' && state.triggers.size > 0) queueEffects(trace, to);
        return;
    }
    if (from === to) {
        checkRecursion(context, lookup);
        return;
    }
    const call: RoutineCall = { from, to, lookup, condition, changed };
    addCall(context, call, match);
}

function addCall(context: QueryContext, call: RoutineCall, match: SqlMatch): void {
    const { state } = context.trace;
    const { to, lookup } = call;
    if (to !== undefined) state.calls.push(call);
    else if (match.status === 'missing' || match.status === 'wrong') {
        for (const name of lookup.names) {
            const calls = state.unbound.get(name) ?? [];
            state.unbound.set(name, [...calls, call]);
        }
    }
}

/**
Only a helper that actually executes text can make a quoted argument a SQL dependency.
The routine's dynamic statements choose which parameters to expand and in what order.
*/
async function checkRoutineCall(
    context: QueryContext,
    declaration: SqlDeclaration,
    callArguments: SqlArgument[],
    scope: RelationScope,
): Promise<void> {
    const { trace } = context;
    const { body } = declaration;
    if (body === undefined || trace.running.has(declaration.id) || !trace.state.runtimeRoutines.has(declaration.id))
        return;
    if (context.mode === 'body' && context.caller.routine !== undefined) {
        trace.state.runtimeRoutines.add(context.caller.routine.id);
        if (body.dynamic !== true) return;
    }
    const rows = listArgumentRows(context, scope, callArguments);
    for (const row of rows) await checkArguments(row, declaration, callArguments, body);
}

async function checkArguments(
    context: QueryContext,
    declaration: SqlDeclaration,
    callArguments: SqlArgument[],
    body: RoutineBody,
): Promise<void> {
    if (context.mode === 'body' && callArguments.length === 0) return;
    const { trace } = context;
    const callee = getRoutineContext(context, declaration);
    callee.values = getArgumentValues(context, declaration.parameters, callArguments);
    trace.running.add(declaration.id);
    const caller = { ...context.caller, name: `${context.caller.name} through ${callee.caller.name}` };
    try {
        await checkRoutineQueries({ ...callee, caller, callee: callee.caller, mode: 'helper' }, body);
    } finally {
        trace.running.delete(declaration.id);
    }
}

async function checkCall(
    context: QueryContext,
    use: Extract<SqlUse, { call: unknown }>,
    origin: SqlOrigin,
): Promise<void> {
    const { kind, call, scope } = use;
    const job = applyJobCall(call, context, origin);
    if (job !== undefined) {
        if (job.command !== undefined)
            await checkSqlCommand({ ...context, caller: job.caller, mode: 'job' }, { command: job.command });
        return;
    }
    const name = getSqlName(call.funcname);
    const callArguments = listCallArguments(call, getCallContext(context, scope, origin));
    const lookup = buildLookup({ kind, name, arguments: callArguments }, origin, context.search);
    const result =
        context.mode === 'helper' ? matchDependency(lookup, context.trace.state) : checkLookup(context, lookup);
    if (context.mode !== 'helper') recordCall(context, lookup, result);
    if (result.declaration !== undefined && context.mode !== 'job')
        await checkRoutineCall(context, result.declaration, callArguments, scope);
}

function isTransitionTable(context: QueryContext, use: Extract<SqlUse, { kind: 'relation' }>): boolean {
    const { relation } = use;
    if (relation.schemaname !== undefined) return false;
    if (context.caller.trigger?.transitions.has(relation.relname ?? '') === true) return true;
    return context.mode === 'body' && context.caller.routine?.returns === 'trigger';
}

function deferTable(context: QueryContext, lookup: SqlLookup): boolean {
    const { trace, caller, condition } = context;
    if (trace.script === undefined || !lookup.target.name.startsWith('pg_temp.')) return false;
    if (trace.script === 'setup' && caller.routine !== undefined) {
        trace.state.runtimeRoutines.add(caller.routine.id);
        return true;
    }
    if (condition === undefined || matchDependency(lookup, trace.state).status === 'found') return false;
    requestEvidence(context, lookup.origin, `Test that ${lookup.target.name} exists when the guarded query runs.`);
    return true;
}

function checkRelation(context: QueryContext, use: Extract<SqlUse, { kind: 'relation' }>, origin: SqlOrigin): void {
    const { relation, write } = use;
    const { trace, condition, changed } = context;
    if (isTransitionTable(context, use)) return;
    const name = getRelationName(relation);
    const lookup = buildLookup({ kind: 'relation', name }, origin, context.search);
    if (deferTable(context, lookup)) return;
    const { declaration } = checkLookup(context, lookup);
    if (declaration === undefined || write === undefined || context.mode === 'job') return;
    const from = getWriter(context);
    const effect = { ...write, origin, table: declaration.id, condition, changed };
    if (from === undefined) queueEffects(trace, effect);
    else {
        const writes = trace.state.writes.get(from) ?? [];
        trace.state.writes.set(from, [...writes, effect]);
    }
}

function checkType(context: QueryContext, type: SqlNodeFields['TypeName'], origin: SqlOrigin): void {
    const name = getSqlName(type.names);
    if (name === '' || type.pct_type === true) return;
    checkLookup(context, buildLookup({ kind: 'type', name }, origin, context.search));
}

// PostgreSQL represents both the operand types and the function names as TypeName.
// The operand sides determine the signature even when RIGHTARG comes first.
function checkOperator(context: QueryContext, fields: SqlNodeFields['DefineStmt']): void {
    const options = new Map(
        listNodeFields(fields.definition, 'DefElem').map(({ defname, arg }) => [
            defname,
            arg !== undefined && 'TypeName' in arg ? arg.TypeName : undefined,
        ]),
    );
    const { source, search } = context;
    const callArguments: SqlArgument[] = [];
    for (const side of ['leftarg', 'rightarg']) {
        const type = options.get(side);
        if (type === undefined) continue;
        checkType(context, type, source.origin(source.offset(type.location)));
        callArguments.push({ type: getRoutineType(context, type) });
    }
    for (const key of ['function', 'procedure', 'restrict', 'join']) {
        const routine = options.get(key);
        if (routine === undefined) continue;
        const name = getSqlName(routine.names);
        const origin = source.origin(source.offset(routine.location));
        const target: SqlTarget = { kind: 'function', name, exact: true };
        if (key === 'function' || key === 'procedure') target.arguments = callArguments;
        checkLookup(context, buildLookup(target, origin, search));
    }
}

async function checkUse(context: QueryContext, use: SqlUse): Promise<void> {
    const origin = context.source.origin(context.source.offset(use.location));
    switch (use.kind) {
        case 'procedure':
        case 'function': {
            await checkCall(context, use, origin);
            break;
        }
        case 'type': {
            checkType(context, use.type, origin);
            break;
        }
        case 'relation': {
            checkRelation(context, use, origin);
            break;
        }
        case 'field': {
            if (context.caller.trigger !== undefined) checkTriggerField(context, use);
            break;
        }
        case 'expression': {
            if (context.caller.trigger !== undefined) checkJsonField(context, use);
            break;
        }
    }
}

function isUseInScope(context: QueryContext, statement: SqlStatement, use: SqlUse): boolean {
    if (use.kind === 'relation' && !isRelationRequired(statement)) return false;
    if (context.mode !== 'helper') return true;
    if (use.kind === 'procedure' || use.kind === 'function') return true;
    if (use.kind !== 'relation') return false;
    return use.relation.schemaname === 'pg_temp';
}

function isRelationRequired(statement: SqlStatement): boolean {
    if (['CreateTrigStmt', 'AlterObjectSchemaStmt'].includes(statement.kind)) return false;
    if (statement.kind === 'RenameStmt' && statement.fields.renameType !== 'OBJECT_COLUMN') return false;
    return !('missing_ok' in statement.fields && statement.fields.missing_ok);
}

function getUseContext(context: QueryContext, routine: SqlDeclaration | undefined, use: SqlUse): QueryContext {
    const start = routine?.body?.standard?.start;
    if (start === undefined || routine?.search === undefined || context.source.offset(use.location) < start)
        return context;
    return { ...context, search: routine.search };
}

export async function checkStatementUses(
    context: QueryContext,
    statement: SqlStatement,
    routine?: SqlDeclaration,
): Promise<void> {
    if (['DropStmt', 'GrantStmt', 'ConstraintsSetStmt'].includes(statement.kind)) return;
    if (statement.kind === 'DefineStmt' && statement.fields.kind === 'OBJECT_OPERATOR') {
        checkOperator(context, statement.fields);
        return;
    }
    const inactive = listInactiveFields(statement, context);
    for (const use of listSqlUses(statement)) {
        if (inactive.has(use.location) && ['field', 'expression'].includes(use.kind)) continue;
        if (!isUseInScope(context, statement, use)) continue;
        const caller = getUseContext(context, routine, use);
        await checkUse(caller, use);
    }
}
