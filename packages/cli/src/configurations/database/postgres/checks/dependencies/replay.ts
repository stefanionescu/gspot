import { getTable } from '#cli/settings/tables.ts';
import type { VariableSetStmt } from '@pgsql/types';
import type { Scope } from '#cli/types/settings.ts';
import { mapSqlSource } from '#cli/parsers/code/sql/values.ts';
import { SEARCH_PATH_SETTING } from '#cli/config/configurations/postgres/schema.ts';
import { getAssignedRole } from '#cli/configurations/database/postgres/checks/schema/roles.ts';
import type { Migration, MigrationSession } from '#cli/types/configurations/postgres/schema.ts';
import { checkCycles } from '#cli/configurations/database/postgres/checks/dependencies/cycles.ts';
import { changeTable } from '#cli/configurations/database/postgres/checks/dependencies/tables.ts';
import { flushEffects } from '#cli/configurations/database/postgres/checks/dependencies/writes.ts';
import { PGTAP_FUNCTIONS, DEPENDENCY_RULES } from '#cli/config/configurations/postgres/dependencies.ts';
import { applyAccessChange } from '#cli/configurations/database/postgres/checks/dependencies/privileges.ts';
import { checkStatementUses } from '#cli/configurations/database/postgres/checks/dependencies/statements.ts';
import { getSearchPath, getCreatedTarget } from '#cli/configurations/database/postgres/checks/schema/names.ts';

import {
    declareSql,
    changeDeclarations,
} from '#cli/configurations/database/postgres/checks/dependencies/declarations.ts';
import {
    checkJobOrder,
    checkRequestHook,
} from '#cli/configurations/database/postgres/checks/dependencies/registrations.ts';
import {
    checkTrigger,
    checkTriggerReplacement,
} from '#cli/configurations/database/postgres/checks/dependencies/triggers.ts';
import {
    formatSite,
    formatDeclaration,
    listDependencyFindings,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import {
    replayTransaction,
    copyDependencyState,
    buildDependencyState,
} from '#cli/configurations/database/postgres/checks/dependencies/transactions.ts';
import type {
    QueryContext,
    DependencyStep,
    SqlDeclaration,
    DependencyTrace,
    DependencyAnalysis,
} from '#cli/types/configurations/postgres/dependencies.ts';
import {
    parseRoutineBody,
    getRoutineContext,
    getDependencyStep,
    checkRoutineQueries,
} from '#cli/configurations/database/postgres/checks/dependencies/bodies.ts';

function applySetting(context: QueryContext, fields: VariableSetStmt): void {
    const { state, transaction } = context.trace;
    const isPersistent = fields.is_local !== true;
    const isSession = context.mode === 'statement' || context.mode === 'helper';
    if (fields.name === SEARCH_PATH_SETTING || fields.kind === 'VAR_RESET_ALL') {
        context.search = getSearchPath(fields, context.search);
        if (!isSession) return;
        state.search = context.search;
        if (transaction !== undefined && isPersistent) transaction.search = state.search;
        return;
    }
    if (isSession) changeRole(context, fields);
}

function changeRole(context: QueryContext, fields: VariableSetStmt): void {
    if (fields.name !== 'role' && fields.name !== 'session_authorization') return;
    const { state, transaction } = context.trace;
    state.role = getAssignedRole(fields, state.role.session);
    if (transaction !== undefined && fields.is_local !== true) transaction.role = state.role;
}

function changeSettings(context: QueryContext, step: DependencyStep): void {
    const { statement } = step;
    if (statement.kind === 'AlterRoleSetStmt' && statement.fields.setstmt !== undefined)
        checkRequestHook(context, statement.fields.setstmt, step);
    if (statement.kind !== 'VariableSetStmt') return;
    const { fields } = statement;
    if (fields.is_local === true && context.trace.transaction === undefined && context.mode === 'statement') return;
    checkRequestHook(context, fields, step);
    applySetting(context, fields);
}

async function inspectRoutine(context: QueryContext, step: DependencyStep, declaration: SqlDeclaration): Promise<void> {
    const { body } = declaration;
    if (body === undefined) return;
    if (body.dynamic === true) context.trace.state.runtimeRoutines.add(declaration.id);
    const routine = getRoutineContext(context, declaration);
    await checkStatementUses({ ...routine, search: context.search }, step.statement, declaration);
    await checkRoutineQueries(routine, body);
    if (declaration.returns === 'trigger') await checkTriggerReplacement(context, declaration);
}

function inspectBeforeChange(trace: DependencyTrace, step: DependencyStep): void {
    const { kind, fields } = step.statement;
    const canEndLifetime = ['DropStmt', 'AlterTableStmt', 'RenameStmt', 'AlterObjectSchemaStmt'].includes(kind);
    if (canEndLifetime || ('replace' in fields && fields.replace)) checkCycles(trace);
    if (['CreateFunctionStmt', 'CreateTrigStmt', 'AlterTableStmt', 'CreateStmt', 'RenameStmt'].includes(kind))
        trace.dirty = true;
}

async function applyStatement(context: QueryContext, step: DependencyStep): Promise<void> {
    const { trace } = context;
    const { statement } = step;
    inspectBeforeChange(trace, step);
    changeSettings(context, step);
    if (statement.kind === 'ConstraintsSetStmt') {
        flushEffects(
            trace,
            () => {
                checkCycles(trace);
            },
            statement.fields,
        );
        return;
    }
    const body =
        statement.kind === 'CreateFunctionStmt' || statement.kind === 'DoStmt'
            ? await parseRoutineBody(step.source, statement, trace.session.cache)
            : undefined;
    const declaration = declareSql(context, step, body);
    if (declaration?.body !== undefined) {
        await inspectRoutine(context, step, declaration);
        return;
    }
    await applySchemaChange(context, step, declaration);
    if (statement.kind === 'DoStmt' && body !== undefined) await checkRoutineQueries(context, body);
}

async function applySchemaChange(
    context: QueryContext,
    step: DependencyStep,
    declaration: SqlDeclaration | undefined,
): Promise<void> {
    const { statement } = step;
    const caller =
        declaration === undefined
            ? context.caller
            : { id: String(declaration.id), name: formatDeclaration(declaration) };
    await checkStatementUses({ ...context, caller }, statement);
    applyAccessChange(context, step);
    changeTable(context, step, declaration);
    changeDeclarations(context, step);
    await checkTrigger(context, step);
}

// Stored code is checked where it is written. A definition found inside a job
// or stored body cannot create declarations in the surrounding migration.
async function visitStatement(context: QueryContext, step: DependencyStep): Promise<void> {
    if (context.mode === 'statement') {
        await applyStatement(context, step);
        return;
    }
    if (getCreatedTarget(step.statement)?.name.startsWith('pg_temp.') === true) {
        if (context.mode === 'helper' && context.caller.routine === undefined) {
            await applyStatement(context, step);
            return;
        }
        if (context.caller.routine !== undefined) context.trace.state.runtimeRoutines.add(context.caller.routine.id);
    }
    changeSettings(context, step);
    await checkStatementUses(context, step.statement);
}

function getContext(trace: DependencyTrace, step: DependencyStep): QueryContext {
    const site = formatSite(step.origin);
    const caller = { name: `Statement at ${site}`, id: `${String(trace.step)}:${site}` };
    return {
        trace,
        caller,
        source: step.source,
        search: trace.state.search,
        mode: 'statement',
        run: visitStatement,
        variables: new Map(),
        values: new Map(),
        predicates: new Map(),
        transitions: new Map(),
        bounds: new Map(),
        rows: new Map(),
    };
}

function startTrace(session: MigrationSession, base: Scope | DependencyAnalysis): DependencyTrace {
    const state = 'state' in base ? copyDependencyState(base.state) : buildDependencyState(base);
    const nextId = 'nextId' in base ? base.nextId : 1;
    return {
        session,
        state,
        nextId,
        firstId: nextId,
        step: 0,
        sites: new Map(),
        observations: [],
        cycles: new Map(),
        blocked: false,
        dirty: false,
        running: new Set(),
        firing: new Set(),
    };
}

async function replay(trace: DependencyTrace, steps: DependencyStep[], policy: 'implicit' | 'explicit'): Promise<void> {
    await replayTransaction(trace, steps, policy, {
        apply: (step) => visitStatement(getContext(trace, step), step),
        inspect: checkCycles,
        flush: () => {
            flushEffects(trace, () => {
                checkCycles(trace);
            });
        },
        stop: (step, message) => {
            const { caller } = getContext(trace, step);
            trace.blocked = true;
            trace.observations.push({
                step: trace.step,
                origin: step.origin,
                caller,
                rule: DEPENDENCY_RULES.input,
                target: message,
                message: `an invalid transaction boundary. ${message}`,
            });
        },
    });
}

function finishTrace(trace: DependencyTrace): DependencyAnalysis {
    trace.session.cancelSignal?.throwIfAborted();
    checkCycles(trace);
    checkJobOrder(trace);
    const findings = listDependencyFindings(trace);
    return { state: trace.state, findings, blocked: trace.blocked, nextId: trace.nextId };
}

export async function checkMigrations(
    session: MigrationSession,
    scope: Scope,
    migrations: readonly Migration[],
): Promise<DependencyAnalysis> {
    const trace = startTrace(session, scope);
    const settings = getTable(scope.settings, 'postgres');
    if (settings.jobs_last) trace.finalFile = migrations.at(-1)?.path;
    for (const migration of migrations) {
        const { path: file, text, statements } = migration;
        const source = mapSqlSource({ text, origin: (offset) => ({ file, text, offset }) }, migration);
        const steps = statements.map((statement) => getDependencyStep(source, statement));
        await replay(trace, steps, settings.assume_in_transaction ? 'implicit' : 'explicit');
        if (trace.blocked) break;
    }
    return finishTrace(trace);
}

export async function checkTestScript(
    session: MigrationSession,
    base: DependencyAnalysis,
    steps: DependencyStep[],
    mode: 'setup' | 'case',
): Promise<DependencyAnalysis> {
    const trace = startTrace(session, base);
    trace.script = mode;
    // The Supabase test runner provides pgTAP to test cases outside migration replay.
    if (trace.state.platform && mode === 'case') {
        for (const name of Object.keys(PGTAP_FUNCTIONS))
            trace.state.extensions.set(`extensions.${name}`, { extension: 'pgtap', kind: 'function' });
    }
    await replay(trace, steps, mode === 'setup' ? 'implicit' : 'explicit');
    return finishTrace(trace);
}
