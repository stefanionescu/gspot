import { findValueAt } from '#cli/system/tables.ts';
import type { Node, ConstraintsSetStmt } from '@pgsql/types';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { SqlOrigin, SqlNodeFields } from '#cli/types/parsers/sql.ts';
import { checkTriggerReads } from '#cli/configurations/database/postgres/checks/dependencies/fields.ts';
import { listColumnNames } from '#cli/configurations/database/postgres/checks/dependencies/conditions.ts';
import { canChange, getReferentialWrite } from '#cli/configurations/database/postgres/checks/dependencies/tables.ts';

import type {
    WriteGuard,
    RowTrigger,
    TableWrite,
    DependencyEdge,
    DependencyTrace,
    DependencyState,
} from '#cli/types/configurations/postgres/dependencies.ts';

function isRowComparison(expression: SqlNodeFields['A_Expr'], write: TableWrite): boolean {
    const [left, field] = listColumnNames(expression.lexpr);
    const [right, column] = listColumnNames(expression.rexpr);
    if (field === undefined || field !== column || canChange(write, field)) return false;
    if (left === 'old') return right === 'new';
    return left === 'new' && right === 'old';
}

function evaluatePredicate(condition: Node, write: TableWrite): boolean | undefined {
    if ('A_Const' in condition && condition.A_Const.boolval !== undefined)
        return condition.A_Const.boolval.boolval === true;
    if (!('A_Expr' in condition) || !isRowComparison(condition.A_Expr, write)) return undefined;
    const { kind, name } = condition.A_Expr;
    if (kind === 'AEXPR_NOT_DISTINCT') return true;
    if (kind === 'AEXPR_DISTINCT' || findValueAt(name, [0, 'String', 'sval']) === '<>') return false;
    return undefined;
}

function canFire(trigger: RowTrigger, write: TableWrite): boolean {
    if (trigger.relation.id !== write.table || trigger.event !== write.event) return false;
    const { columns, row } = trigger.fields;
    if (row === true && write.empty === true) return false;
    const watched = listNodeFields(columns, 'String');
    return watched.length === 0 || watched.some((field) => write.columns.includes(field.sval ?? ''));
}

function getTriggerGuard(trigger: RowTrigger, write: TableWrite): WriteGuard | undefined {
    if (!canFire(trigger, write)) return undefined;
    const { whenClause } = trigger.fields;
    if (whenClause === undefined) return { condition: write.condition };
    const test = evaluatePredicate(whenClause, write);
    if (test === false) return undefined;
    return { condition: test === true ? write.condition : `the WHEN predicate of ${trigger.name}` };
}

function getChangeGuard(write: TableWrite, guards: WriteGuard[]): WriteGuard | undefined {
    if (guards.length === 0 || guards.some((guard) => guard.changed === undefined)) return {};
    const changed = guards.flatMap((guard) => guard.changed ?? []);
    if (!changed.some((column) => canChange(write, column))) return undefined;
    return { condition: 'the transition rows contain changed keys' };
}

function isDeferred(state: DependencyState, trigger: RowTrigger): boolean {
    if (trigger.fields.deferrable !== true) return false;
    return state.deferred.get(trigger.name) ?? state.deferred.get('') ?? trigger.fields.initdeferred === true;
}

/**
A restrictive foreign key has no write edge. Follow cascading changes in order.
Revisiting the same assignment through a self reference adds no new event.
*/
function* listWriteEffects(state: DependencyState, start: TableWrite) {
    const queue: Array<{ write: TableWrite; via: SqlOrigin[] }> = [{ write: start, via: [] }];
    const visited = new Set<string>();
    for (let index = 0; index < queue.length; index++) {
        const effect = queue[index];
        if (effect === undefined) continue;
        const { write, via } = effect;
        const key = JSON.stringify([write.table, write.event, write.columns, write.unchanged]);
        if (visited.has(key)) continue;
        visited.add(key);
        for (const trigger of state.triggers.values()) {
            const guard = getTriggerGuard(trigger, write);
            if (guard !== undefined) yield { trigger, condition: guard.condition, write, via };
        }
        for (const action of state.actions) {
            const child = getReferentialWrite(write, action);
            if (child !== undefined) queue.push({ write: child, via: [...via, child.origin] });
        }
    }
}

function listWriteGuards(state: DependencyState) {
    const guards = new Map<number, WriteGuard[]>(state.writes);
    for (const call of state.calls) {
        const entries = guards.get(call.from) ?? [];
        guards.set(call.from, [...entries, call]);
    }
    return guards;
}

function* listEdgesForWrite(
    trace: DependencyTrace,
    guards: Map<number, WriteGuard[]>,
    from: number,
    change: TableWrite,
) {
    for (const { trigger, condition, write, via } of listWriteEffects(trace.state, change)) {
        if (isDeferred(trace.state, trigger) && !trace.firing.has(trigger.id)) continue;
        const test = getChangeGuard(write, guards.get(trigger.id) ?? []);
        if (test === undefined) continue;
        yield { from, to: trigger.id, origin: change.origin, via, condition: condition ?? test.condition };
    }
}

function queueRoutineEffects(trace: DependencyTrace, id: number, queue: Array<TableWrite | number>): void {
    const { state } = trace;
    const trigger = state.triggers.get(id);
    if (trigger !== undefined) checkTriggerReads(trace, trigger);
    const calls = state.calls.filter((call) => call.from === id);
    const targets = calls.flatMap((call) => (call.to === undefined ? [] : [call.to]));
    const writes = state.writes.get(id) ?? [];
    queue.push(...targets, ...writes);
}

function setConstraintMode(state: DependencyState, setting: ConstraintsSetStmt, names: string[]): void {
    if (names.length === 0) state.deferred.clear();
    const selected = names.length === 0 ? [''] : names;
    for (const name of selected) state.deferred.set(name, setting.deferred === true);
}

function firePendingTriggers(trace: DependencyTrace, names: string[]): void {
    const { state, firing } = trace;
    for (const id of state.pending) {
        const trigger = state.triggers.get(id);
        if (trigger === undefined) continue;
        if (names.length > 0 && !names.includes(trigger.name)) continue;
        firing.add(id);
        state.pending.delete(id);
        queueEffects(trace, id);
    }
}

export function listWriteEdges(trace: DependencyTrace): DependencyEdge[] {
    const edges: DependencyEdge[] = [];
    const guards = listWriteGuards(trace.state);
    for (const [from, writes] of trace.state.writes) {
        for (const change of writes) {
            for (const edge of listEdgesForWrite(trace, guards, from, change)) edges.push(edge);
        }
    }
    return edges;
}

export function queueEffects(trace: DependencyTrace, source: TableWrite | number): void {
    const { state } = trace;
    const queue = [source];
    const seen = new Set<number>();
    for (let effect = queue.pop(); effect !== undefined; effect = queue.pop()) {
        if (typeof effect === 'number') {
            if (seen.has(effect)) continue;
            seen.add(effect);
            queueRoutineEffects(trace, effect, queue);
            continue;
        }
        for (const { trigger } of listWriteEffects(state, effect)) {
            if (!isDeferred(state, trigger)) queue.push(trigger.id);
            else if (!trace.firing.has(trigger.id)) state.pending.add(trigger.id);
        }
    }
}

/**
SET CONSTRAINTS IMMEDIATE runs the selected pending triggers at the statement.
A commit runs the rest, including new writes from each queued trigger.
A savepoint rollback restores the old queue and modes.
*/
export function flushEffects(trace: DependencyTrace, inspect: () => void, setting?: ConstraintsSetStmt): void {
    const names = listNodeFields(setting?.constraints, 'RangeVar').map((field) => field.relname ?? '');
    if (setting !== undefined) {
        setConstraintMode(trace.state, setting, names);
        if (setting.deferred === true) return;
    }
    firePendingTriggers(trace, names);
    if (trace.firing.size === 0) return;
    trace.dirty = true;
    inspect();
    trace.firing.clear();
}
