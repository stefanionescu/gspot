import { findValueAt } from '#cli/system/tables.ts';
import { walkStatements } from '#cli/parsers/code/sql/plpgsql.ts';
import { listSqlUses } from '#cli/parsers/code/sql/references.ts';
import type { SqlUse, SqlOrigin, SqlStatement, RelationScope } from '#cli/types/parsers/sql.ts';
import { queueEffects } from '#cli/configurations/database/postgres/checks/dependencies/writes.ts';
import { listCallArguments } from '#cli/configurations/database/postgres/checks/dependencies/calls.ts';
import { listJobUses } from '#cli/configurations/database/postgres/checks/dependencies/registrations.ts';

import {
    checkSqlCommand,
    checkSqlArguments,
} from '#cli/configurations/database/postgres/checks/dependencies/bodies.ts';
import {
    getSqlName,
    getRelationName,
    quoteIdentifier,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import {
    buildLookup,
    checkLookup,
    requestEvidence,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import {
    findRow,
    checkJsonField,
    checkTriggerField,
} from '#cli/configurations/database/postgres/checks/dependencies/fields.ts';
import type {
    SqlMatch,
    SqlLookup,
    RoutineCall,
    QueryContext,
    SqlDeclaration,
} from '#cli/types/configurations/postgres/dependencies.ts';

function getWriter(context: QueryContext): number | undefined {
    if (context.mode === 'trigger') return context.caller.trigger?.id;
    if (context.mode === 'body') return context.caller.routine?.id;
    return undefined;
}

function checkRecursion(context: QueryContext, lookup: SqlLookup): void {
    const parsed = context.caller.routine?.body?.parsed;
    const statements = walkStatements(parsed?.body ?? []).toArray();
    const steps = new Set(
        lookup.target.args?.map((arg) => findValueAt(arg.node, ['A_Expr', 'name', 0, 'String', 'sval'])),
    );
    const isStop = statements.some(
        (statement) =>
            statement.kind === 'if' &&
            statement.children.some((child) => child.kind === 'return' || child.kind === 'exit'),
    );
    const message = [
        steps.has('+')
            ? 'Test that the increasing argument reaches its last value.'
            : 'Show how the position advances or the input shrinks.',
        steps.has('-')
            ? 'Check the final decrement and exhausted input.'
            : 'Verify a decreasing bound for each repeated call.',
        isStop ? 'Run the stopping branch at the boundary.' : 'Show the stopping case and test it at the boundary.',
    ];
    requestEvidence(context, lookup.origin, `Direct recursion in ${lookup.target.name}. ${message.join(' ')}`);
}

function recordCall(context: QueryContext, lookup: SqlLookup, match: SqlMatch): void {
    const { trace, condition, changed } = context;
    const { state } = trace;
    const from = getWriter(context);
    const to = match.declaration?.id;
    if (from === undefined) {
        if (to !== undefined && context.mode !== 'job' && state.triggers.size > 0) queueEffects(state, to);
        return;
    }
    if (from === to) {
        checkRecursion(context, lookup);
        return;
    }
    const call: RoutineCall = { from, to, lookup, condition, changed };
    if (to !== undefined) state.calls.push(call);
    else if (match.status === 'missing' || match.status === 'wrong') {
        for (const name of lookup.names) {
            const calls = state.unbound.get(name) ?? [];
            state.unbound.set(name, [...calls, call]);
        }
    }
}

function getCallContext(context: QueryContext, scope: RelationScope, origin: SqlOrigin): QueryContext {
    if (scope.aliases.size === 0) return context;
    const variables = new Map(context.variables);
    for (const alias of scope.aliases.keys()) {
        if (!scope.visible.has(alias)) continue;
        const row = findRow(context, scope, alias, origin);
        if (row === undefined) continue;
        variables.set(quoteIdentifier(alias), row.name);
        for (const [column, type] of row.fields ?? []) {
            const field = quoteIdentifier(column);
            variables.set(`${quoteIdentifier(alias)}.${field}`, type);
            if (scope.aliases.size === 1 && !variables.has(field)) variables.set(field, type);
        }
    }
    return { ...context, variables };
}

async function checkCall(
    context: QueryContext,
    use: Extract<SqlUse, { call: unknown }>,
    origin: SqlOrigin,
): Promise<void> {
    const { kind, call, scope } = use;
    const job = listJobUses(call, context, origin);
    if (job !== undefined) {
        if (job.command !== undefined)
            await checkSqlCommand({ ...context, caller: job.caller, mode: 'job' }, { command: job.command });
        return;
    }
    const name = getSqlName(call.funcname);
    const args = listCallArguments(call, getCallContext(context, scope, origin));
    const lookup = buildLookup({ kind, name, args }, origin, context.search);
    const result = checkLookup(context, lookup);
    recordCall(context, lookup, result);
    if (result.declaration !== undefined && context.mode !== 'job')
        await checkSqlArguments(context, result.declaration, args);
}

function checkRelation(context: QueryContext, use: Extract<SqlUse, { kind: 'relation' }>, origin: SqlOrigin): void {
    const { relation, write } = use;
    const { trace, condition, changed } = context;
    if (relation.schemaname === undefined) {
        if (context.caller.trigger?.transitions.has(relation.relname ?? '') === true) return;
        if (context.mode === 'body' && context.caller.routine?.returns === 'trigger') return;
    }
    const name = getRelationName(relation);
    const lookup = buildLookup({ kind: 'relation', name }, origin, context.search);
    const { declaration } = checkLookup(context, lookup);
    if (declaration === undefined || write === undefined || context.mode === 'job') return;
    const from = getWriter(context);
    const effect = { ...write, origin, table: declaration.id, condition, changed };
    if (from === undefined) queueEffects(trace.state, effect);
    else {
        const writes = trace.state.writes.get(from) ?? [];
        trace.state.writes.set(from, [...writes, effect]);
    }
}

function checkType(context: QueryContext, use: Extract<SqlUse, { kind: 'type' }>, origin: SqlOrigin): void {
    const name = getSqlName(use.type.names);
    if (name === '') return;
    if (use.type.pct_type === true) {
        const relation = getSqlName(use.type.names?.slice(0, -1));
        checkLookup(context, buildLookup({ kind: 'relation', name: relation }, origin, context.search));
    } else checkLookup(context, buildLookup({ kind: 'type', name }, origin, context.search));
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
            checkType(context, use, origin);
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
            if (context.caller.trigger !== undefined) checkJsonField(context, use, origin);
            break;
        }
    }
}

export async function checkStatementUses(
    context: QueryContext,
    statement: SqlStatement,
    routine?: SqlDeclaration,
): Promise<void> {
    if (statement.kind === 'DropStmt' || statement.kind === 'GrantStmt' || statement.kind === 'ConstraintsSetStmt')
        return;
    for (const use of listSqlUses(statement)) {
        if (
            use.kind === 'relation' &&
            (statement.kind === 'CreateTrigStmt' || statement.kind === 'AlterObjectSchemaStmt')
        )
            continue;
        if (
            use.kind === 'relation' &&
            statement.kind === 'RenameStmt' &&
            statement.fields.renameType !== 'OBJECT_COLUMN'
        )
            continue;
        if (use.kind === 'relation' && 'missing_ok' in statement.fields && statement.fields.missing_ok) continue;
        const start = routine?.body?.standard?.start;
        const isInside = start !== undefined && context.source.offset(use.location) >= start;
        const caller = isInside
            ? { ...context, search: routine?.search === undefined ? context.search : routine.search }
            : context;
        await checkUse(caller, use);
    }
}
