import type { TransactionStmt } from '@pgsql/types';
import type { Scope } from '#cli/types/settings.ts';
import { PUBLIC_SCHEMA, TRANSACTION_ENDS, TRANSACTION_STARTS } from '#cli/config/configurations/postgres/schema.ts';

import type {
    DependencyStep,
    SqlDeclaration,
    DependencyTrace,
    DependencyState,
    TransactionSteps,
} from '#cli/types/configurations/postgres/dependencies.ts';

function beginTransaction(trace: DependencyTrace, start: 'implicit' | 'explicit' | 'chain'): void {
    const { state } = trace;
    trace.transaction = {
        start,
        before: copyDependencyState(state),
        points: [],
        role: state.role,
        search: state.search,
    };
}

function endTransaction(trace: DependencyTrace, end: 'commit' | 'rollback'): void {
    const transaction = trace.transaction!;
    if (end === 'rollback') trace.state = transaction.before;
    else {
        trace.state.search = transaction.search;
        trace.state.role = transaction.role;
        trace.state.pending.clear();
        trace.state.deferred.clear();
    }
    trace.transaction = undefined;
}

function visitSavepoint(trace: DependencyTrace, fields: TransactionStmt): string | undefined {
    const transaction = trace.transaction!;
    const name = fields.savepoint_name;
    if (name === undefined) return 'This transaction statement needs a local savepoint.';
    const { points, role, search } = transaction;
    if (fields.kind === 'TRANS_STMT_SAVEPOINT') {
        points.push({ name, state: copyDependencyState(trace.state), role, search });
        return undefined;
    }
    const index = points.findLastIndex((point) => point.name === name);
    const point = points[index];
    if (point === undefined) return `Savepoint ${name} is not active.`;
    if (fields.kind === 'TRANS_STMT_RELEASE') points.splice(index);
    else {
        points.splice(index + 1);
        trace.state = copyDependencyState(point.state);
        transaction.role = point.role;
        transaction.search = point.search;
    }
    return undefined;
}

function changeTransaction(trace: DependencyTrace, fields: TransactionStmt, flush: () => void): string | undefined {
    const { kind, chain } = fields;
    if (TRANSACTION_STARTS.has(kind)) {
        if (trace.transaction === undefined) beginTransaction(trace, 'explicit');
        else if (trace.transaction.start === 'implicit') trace.transaction.start = 'explicit';
        else return 'A transaction is already open.';
        return undefined;
    }
    if (trace.transaction === undefined) return 'This statement needs an open transaction.';
    if (!TRANSACTION_ENDS.has(kind)) return visitSavepoint(trace, fields);
    if (kind === 'TRANS_STMT_COMMIT') flush();
    endTransaction(trace, kind === 'TRANS_STMT_ROLLBACK' ? 'rollback' : 'commit');
    if (chain === true) beginTransaction(trace, 'chain');
    return undefined;
}

export function forgetBody(state: DependencyState, id: number): void {
    state.calls = state.calls.filter((edge) => edge.from !== id);
    state.writes.delete(id);
    for (const [name, calls] of state.unbound) {
        const others = calls.filter((edge) => edge.from !== id);
        if (others.length === 0) state.unbound.delete(name);
        else if (others.length !== calls.length) state.unbound.set(name, others);
    }
}

export function replaceDeclaration(state: DependencyState, declaration: SqlDeclaration): void {
    const others = state.declarations.get(declaration.name)?.filter((each) => each.id !== declaration.id) ?? [];
    state.declarations.set(declaration.name, [...others, declaration]);
}

export function createDependencyState(scope: Scope): DependencyState {
    const isPlatform = scope.configurations.some((configuration) => configuration.name === 'supabase');
    return {
        declarations: new Map(),
        extensions: new Map(),
        dropped: new Map(),
        unbound: new Map(),
        calls: [],
        writes: new Map(),
        triggers: new Map(),
        actions: [],
        jobs: new Map(),
        deferred: new Map(),
        pending: new Set(),
        role: { session: undefined, current: undefined },
        search: [PUBLIC_SCHEMA],
        defaults: new Map(),
        roles: new Map(),
        noInherit: new Set(),
        platform: isPlatform,
    };
}

// Entries are replaced on change. Only the maps and lists of a savepoint or test
// need their own storage. The parsed statements and unmodified entries stay shared.
export function copyDependencyState(state: DependencyState): DependencyState {
    return {
        ...state,
        declarations: new Map(state.declarations),
        extensions: new Map(state.extensions),
        dropped: new Map(state.dropped),
        calls: [...state.calls],
        unbound: new Map(state.unbound),
        writes: new Map(state.writes),
        triggers: new Map(state.triggers),
        actions: [...state.actions],
        jobs: new Map(state.jobs),
        deferred: new Map(state.deferred),
        pending: new Set(state.pending),
        defaults: new Map(state.defaults),
        roles: new Map(state.roles),
        noInherit: new Set(state.noInherit),
    };
}

/**
Migrations have a transaction per file when the runner supplies one. A test setup
shares one transaction across all its includes. Observations live outside snapshots.
*/
export async function replayTransaction(
    trace: DependencyTrace,
    steps: DependencyStep[],
    policy: 'implicit' | 'explicit',
    actions: TransactionSteps,
): Promise<void> {
    if (steps.length === 0) return;
    if (policy === 'implicit') beginTransaction(trace, 'implicit');
    for (const step of steps) {
        trace.session.cancelSignal?.throwIfAborted();
        trace.step++;
        if (step.statement.kind !== 'TransactionStmt') {
            await actions.apply(step);
            if (trace.transaction === undefined) actions.flush();
            if (trace.blocked) return;
            continue;
        }
        actions.inspect();
        const message = changeTransaction(trace, step.statement.fields, actions.flush);
        if (message !== undefined) {
            actions.stop(step, message);
            return;
        }
    }
    if (trace.transaction === undefined) return;
    if (trace.transaction.start === 'explicit' && policy === 'explicit') {
        actions.stop(steps.at(-1)!, 'The transaction has no COMMIT or ROLLBACK.');
        return;
    }
    actions.flush();
    endTransaction(trace, 'commit');
}
