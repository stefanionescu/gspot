import type { FuncCall, VariableSetStmt } from '@pgsql/types';
import { getSqlValue } from '#cli/parsers/code/sql/values.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { SqlOrigin, SqlCommand } from '#cli/types/parsers/sql.ts';

import {
    getSqlName,
    listIdentifiers,
    quoteIdentifier,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type {
    SqlCaller,
    QueryContext,
    DependencyStep,
    DependencyTrace,
} from '#cli/types/configurations/postgres/dependencies.ts';
import {
    formatSite,
    buildLookup,
    checkLookup,
    requestEvidence,
    reportDependency,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import {
    JOB_FIELDS,
    REQUEST_HOOK,
    DEPENDENCY_RULES,
    QUALIFIED_NAME_LENGTH,
    ANONYMOUS_JOB_ARGUMENTS,
} from '#cli/config/configurations/postgres/dependencies.ts';

function getJobArguments(call: FuncCall, name: string, context: QueryContext): Map<string, SqlCommand | undefined> {
    const callArguments = call.args ?? [];
    const offset = name === 'cron.schedule' && callArguments.length === ANONYMOUS_JOB_ARGUMENTS ? 1 : 0;
    const values = new Map<string, SqlCommand | undefined>();
    for (const [index, node] of callArguments.entries()) {
        const field = 'NamedArgExpr' in node ? node.NamedArgExpr.name : JOB_FIELDS[index + offset];
        if (field === undefined) continue;
        values.set(field, getSqlValue(node, context.source, context.values));
    }
    return values;
}

function buildJobCaller(origin: SqlOrigin, name: string | undefined): SqlCaller {
    const site = formatSite(origin);
    const label = name === undefined ? `job at ${site}` : `job ${name}`;
    return { name: label, id: site, job: true };
}

function registerJob(context: QueryContext, origin: SqlOrigin, name: string | undefined): void {
    const { jobs } = context.trace.state;
    const key = name ?? formatSite(origin);
    const previous = jobs.get(key);
    if (previous !== undefined)
        reportDependency(context, origin, DEPENDENCY_RULES.jobDuplicate, {
            target: key,
            message: `the active name ${key} again. The first registration is at ${formatSite(previous.origin)}.`,
        });
    jobs.set(key, { origin, step: context.trace.step, name });
}

function removeJob(call: FuncCall, context: QueryContext, origin: SqlOrigin): void {
    const job = getSqlValue(call.args?.[0], context.source, context.values);
    if (job === undefined) {
        requestEvidence(context, origin, 'Check which job the removal names.');
        return;
    }
    context.trace.state.jobs.delete(job.text);
}

function registerSchedule(call: FuncCall, name: string, context: QueryContext, origin: SqlOrigin) {
    const values = getJobArguments(call, name, context);
    const key = values.get('job_name')?.text;
    const caller = buildJobCaller(origin, key);
    if (values.has('job_name') && key === undefined)
        requestEvidence(context, origin, 'Check the name passed to the scheduler.');
    registerJob({ ...context, caller }, origin, key);
    return { values, caller };
}

function getHookName(setting: VariableSetStmt, step: DependencyStep) {
    const value = listNodeFields(setting.args, 'A_Const')[0];
    const text = value?.sval?.sval;
    const origin = step.source.origin(step.source.offset(value?.location ?? setting.location));
    return { text, origin };
}

export function applyJobCall(
    call: FuncCall,
    context: QueryContext,
    origin: SqlOrigin,
): { caller: SqlCaller; command?: SqlCommand | undefined } | undefined {
    const name = getSqlName(call.funcname);
    if (name === 'cron.unschedule') {
        removeJob(call, context, origin);
        return { caller: context.caller };
    }
    if (name !== 'cron.schedule' && name !== 'cron.schedule_in_database') return undefined;
    const { values, caller } = registerSchedule(call, name, context, origin);
    if (name === 'cron.schedule_in_database' && values.get('database')?.text !== 'postgres') {
        requestEvidence({ ...context, caller }, origin, 'Verify the scheduled command in its target database.');
        return { caller };
    }
    const command = values.get('command');
    if (command === undefined)
        requestEvidence({ ...context, caller }, origin, 'Verify the SQL passed to the scheduler.');
    return { caller, command };
}

export function checkJobOrder(trace: DependencyTrace): void {
    if (trace.finalFile === undefined) return;
    for (const [key, { name, origin, step }] of trace.state.jobs) {
        if (origin.file === trace.finalFile) continue;
        trace.observations.push({
            caller: buildJobCaller(origin, name),
            step,
            origin,
            rule: DEPENDENCY_RULES.placement,
            target: key,
            message: `a registration before the last migration, ${trace.finalFile}. Schedule new jobs in the final migration.`,
        });
    }
}

export function checkRequestHook(context: QueryContext, setting: VariableSetStmt, step: DependencyStep): void {
    if (setting.name !== REQUEST_HOOK || setting.kind !== 'VAR_SET_VALUE') return;
    const { text, origin } = getHookName(setting, step);
    if (text === '') return;
    const names = listIdentifiers(text ?? '');
    if (names.length === 0 || names.length > QUALIFIED_NAME_LENGTH) {
        reportDependency(context, origin, DEPENDENCY_RULES.hook, {
            target: REQUEST_HOOK,
            message: 'an invalid request hook. Name the function in pgrst.db_pre_request.',
        });
        return;
    }
    const target = {
        kind: 'function' as const,
        name: names.map((identifier) => quoteIdentifier(identifier)).join('.'),
        arguments: [],
    };
    const caller = { name: REQUEST_HOOK, id: formatSite(origin) };
    checkLookup({ ...context, caller }, buildLookup(target, origin, context.search), DEPENDENCY_RULES.hook);
}
