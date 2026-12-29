import { findValueAt } from '#cli/system/tables.ts';
import type { SqlOrigin } from '#cli/types/parsers/sql.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type {Node, ConstraintsSetStmt} from '@pgsql/types';
import { getReferentialWrite } from '#cli/configurations/database/postgres/checks/dependencies/tables.ts';

import type {
    WriteGuard,
    RowTrigger,
    TableWrite,
    DependencyEdge,
    DependencyTrace,
    DependencyState,
} from '#cli/types/configurations/postgres/dependencies.ts';

function canChange(write: TableWrite, column: string): boolean {
    return write.event !== 'UPDATE' || (write.columns.includes(column) && !write.unchanged.includes(column));
}

function getRowField(node: Node | undefined): string[] {
    if (node === undefined || !('ColumnRef' in node)) return [];
    return listNodeFields(node.ColumnRef.fields, 'String').map((field) => field.sval ?? '');
}

function evaluatePredicate(condition: Node, write: TableWrite): boolean | undefined {
    if ('A_Const' in condition && condition.A_Const.boolval !== undefined)
        return condition.A_Const.boolval.boolval === true;
    if (!('A_Expr' in condition)) return undefined;
    const { kind, name, lexpr, rexpr } = condition.A_Expr;
    const [left, field] = getRowField(lexpr);
    const [right, column] = getRowField(rexpr);
    if (field === undefined || field !== column || canChange(write, field)) return undefined;
    if (!((left === 'old' && right === 'new') || (left === 'new' && right === 'old'))) return undefined;
    if (kind === 'AEXPR_NOT_DISTINCT') return true;
    if (kind === 'AEXPR_DISTINCT' || findValueAt(name, [0, 'String', 'sval']) === '<>') return false;
    return undefined;
}

function getTriggerCondition(trigger: RowTrigger, write: TableWrite): string | false | undefined {
    if (trigger.relation.id !== write.table || trigger.event !== write.event) return false;
    const { columns, whenClause, row } = trigger.fields;
    const watched = listNodeFields(columns, 'String');
    if (watched.length > 0 && !watched.some((field) => write.columns.includes(field.sval ?? ''))) return false;
    if (row === true && write.empty === true) return false;
    if (whenClause === undefined) return write.condition;
    const test = evaluatePredicate(whenClause, write);
    if (test === false) return false;
    return test === true ? write.condition : `the WHEN predicate of ${trigger.name}`;
}

function getDeferred(state: DependencyState, trigger: RowTrigger): boolean {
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
    for (const { write, via } of queue) {
        const key = JSON.stringify([write.table, write.event, write.columns, write.unchanged]);
        if (visited.has(key)) continue;
        visited.add(key);
        for (const trigger of state.triggers.values()) {
            const condition = getTriggerCondition(trigger, write);
            if (condition !== false) yield { trigger, condition, write, via };
        }
        for (const action of state.actions) {
            const child = getReferentialWrite(write, action);
            if (child !== undefined) queue.push({ write: child, via: [...via, child.origin] });
        }
    }
}

function getChangeGuard(write: TableWrite, guards: WriteGuard[]): string | false | undefined {
    if (guards.length === 0 || guards.some((guard) => guard.changed === undefined)) return undefined;
    if (!guards.some((guard) => guard.changed!.some((column) => canChange(write, column)))) return false;
    return 'the transition rows contain changed keys';
}

export function listWriteEdges(trace: DependencyTrace): DependencyEdge[] {
    const { state } = trace;
    const edges: DependencyEdge[] = [];
    const guards = new Map<number, WriteGuard[]>(state.writes);
    for (const call of state.calls) {
        const entries = guards.get(call.from) ?? [];
        guards.set(call.from, [...entries, call]);
    }
    for (const [from, writes] of state.writes) {
        for (const change of writes) {
            for (const { trigger, condition, write, via } of listWriteEffects(state, change)) {
                if (getDeferred(state, trigger) && !trace.firing.has(trigger.id)) continue;
                const test = getChangeGuard(write, guards.get(trigger.id) ?? []);
                if (test === false) continue;
                edges.push({ from, to: trigger.id, origin: change.origin, via, condition: condition ?? test });
            }
        }
    }
    return edges;
}

export function queueEffects(state: DependencyState, source: TableWrite | number): void {
    const queue = [source];
    const seen = new Set<number>();
    for (const effect of queue) {
        if (typeof effect === 'number') {
            if (seen.has(effect)) continue;
            seen.add(effect);
            for (const call of state.calls) if (call.from === effect && call.to !== undefined) queue.push(call.to);
            queue.push(...(state.writes.get(effect) ?? []));
            continue;
        }
        for (const { trigger } of listWriteEffects(state, effect)) {
            if (getDeferred(state, trigger)) state.pending.add(trigger.id);
            else queue.push(trigger.id);
        }
    }
}

/**
SET CONSTRAINTS IMMEDIATE runs the selected pending triggers at the statement.
A commit runs the rest. A savepoint rollback restores the old queue and modes.
*/
export function flushEffects(trace: DependencyTrace, inspect: () => void, setting?: ConstraintsSetStmt): void {
    const { state } = trace;
    const names = listNodeFields(setting?.constraints, 'RangeVar').map((field) => field.relname ?? '');
    const isAll = names.length === 0;
    if (setting !== undefined) {
        if (isAll) state.deferred.clear();
        for (const name of isAll ? [''] : names) state.deferred.set(name, setting.deferred === true);
        if (setting.deferred === true) return;
    }
    for (const id of state.pending) {
        const trigger = state.triggers.get(String(id));
        if (trigger === undefined || (!isAll && !names.includes(trigger.name))) continue;
        trace.firing.add(id);
        state.pending.delete(id);
    }
    if (trace.firing.size === 0) return;
    trace.dirty = true;
    inspect();
    trace.firing.clear();
}
