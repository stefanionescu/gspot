import { listSqlUses } from '#cli/parsers/code/sql/references.ts';
import { decodeSqlLiteral } from '#cli/parsers/code/sql/values.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { listPostgresTokens } from '#cli/parsers/code/sql/tokens.ts';
import type { SqlEvent, SqlCommand, SqlNodeFields } from '#cli/types/parsers/sql.ts';
import { TRIGGER_TIMING, TRIGGER_EVENTS, DEPENDENCY_RULES } from '#cli/config/configurations/postgres/dependencies.ts';

import {
    forgetBody,
    replaceDeclaration,
} from '#cli/configurations/database/postgres/checks/dependencies/transactions.ts';
import {
    getRoutineContext,
    checkRoutineQueries,
} from '#cli/configurations/database/postgres/checks/dependencies/bodies.ts';
import {
    checkTriggerField,
    checkTriggerColumns,
} from '#cli/configurations/database/postgres/checks/dependencies/fields.ts';
import {
    getSqlName,
    findNameOrigin,
    listIdentifiers,
    getRelationName,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type {
    RowTrigger,
    QueryContext,
    DependencyStep,
    SqlDeclaration,
    DependencyState,
} from '#cli/types/configurations/postgres/dependencies.ts';
import {
    formatSite,
    buildLookup,
    checkLookup,
    matchDependency,
    reportDependency,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';

function listTriggerArguments(step: DependencyStep, fields: SqlNodeFields['CreateTrigStmt']): SqlCommand[] {
    const { source, statement } = step;
    const words = listPostgresTokens(source.text.slice(statement.start, statement.end));
    const start = words.findLastIndex((word) => word.text === '(') + 1;
    const tokens = words.slice(start).filter((word) => word.text !== ',');
    return listNodeFields(fields.args, 'String').map(({ sval = '' }, index) => {
        const word = tokens[index];
        if (word === undefined) return { text: sval, origin: () => step.origin };
        const at = statement.start + word.start;
        if (!word.text.includes("'") && !word.text.startsWith('$'))
            return { text: sval, origin: () => source.origin(at) };
        return decodeSqlLiteral(source, at, sval);
    });
}

function removeTriggers(state: DependencyState, relation: SqlDeclaration, name: string): void {
    for (const [key, trigger] of state.triggers) {
        if (trigger.relation.id !== relation.id || trigger.name !== name) continue;
        state.triggers.delete(key);
        forgetBody(state, trigger.id);
        state.pending.delete(trigger.id);
    }
}

function getTriggerNames(node: SqlNodeFields['List']) {
    const names = node.items ?? [];
    const trigger = listNodeFields(names, 'String').at(-1)?.sval;
    return { names: names.slice(0, -1), trigger };
}

function dropTriggers(context: QueryContext, step: DependencyStep): void {
    const { statement, origin } = step;
    if (statement.kind !== 'DropStmt' || statement.fields.removeType !== 'OBJECT_TRIGGER') return;
    for (const node of listNodeFields(statement.fields.objects, 'List')) {
        const { names, trigger } = getTriggerNames(node);
        const name = getSqlName(names);
        const { state } = context.trace;
        const lookup = buildLookup({ kind: 'relation', name }, origin, context.search);
        const match =
            statement.fields.missing_ok === true ? matchDependency(lookup, state) : checkLookup(context, lookup);
        if (match.declaration !== undefined && trigger !== undefined) removeTriggers(state, match.declaration, trigger);
    }
}

function getTriggerRelation(
    context: QueryContext,
    step: DependencyStep,
    fields: SqlNodeFields['CreateTrigStmt'],
): SqlDeclaration | undefined {
    if (fields.relation === undefined) return undefined;
    const name = getRelationName(fields.relation);
    const origin = step.source.origin(step.source.offset(fields.relation.location));
    const match = checkLookup(context, buildLookup({ kind: 'relation', name }, origin, context.search));
    if (match.status !== 'found' || match.declaration !== undefined) return match.declaration;
    // A platform relation can receive a trigger even when its columns are external.
    const relation: SqlDeclaration = {
        id: context.trace.nextId++,
        kind: 'relation',
        name,
        schema: fields.relation.schemaname ?? '',
        parameters: [],
        origin,
        fields: undefined,
        access: new Map(),
    };
    replaceDeclaration(context.trace.state, relation);
    return relation;
}

function getTransitionTables(fields: SqlNodeFields['CreateTrigStmt']) {
    const transitions = new Map<string, string>();
    for (const entry of listNodeFields(fields.transitionRels, 'TriggerTransition')) {
        if (entry.name !== undefined) transitions.set(entry.name, entry.isNew === true ? 'new' : 'old');
    }
    return transitions;
}

function listTriggerEvents(
    context: QueryContext,
    step: DependencyStep,
    routine: SqlDeclaration,
    relation: SqlDeclaration,
): RowTrigger[] {
    const { statement, origin } = step;
    if (statement.kind !== 'CreateTrigStmt') return [];
    const { fields } = statement;
    const name = fields.trigname ?? '';
    const { state } = context.trace;
    const previous = state.triggers.values().find((each) => each.name === name && each.relation.id === relation.id);
    if (previous !== undefined && fields.replace !== true) {
        reportDependency(context, origin, DEPENDENCY_RULES.duplicate, {
            target: name,
            message: `trigger ${name} twice on ${relation.name}. The first definition is at ${formatSite(previous.origin)}.`,
        });
        return [];
    }
    if (previous !== undefined) removeTriggers(state, relation, name);
    const triggerArguments = listTriggerArguments(step, fields);
    const transitions = getTransitionTables(fields);
    const events = Object.keys(TRIGGER_EVENTS) as SqlEvent[];
    return events
        .filter((event) => ((fields.events ?? 0) & TRIGGER_EVENTS[event]) !== 0)
        .map((event) => ({
            name,
            event,
            origin,
            transitions,
            arguments: triggerArguments,
            relation,
            fields,
            id: context.trace.nextId++,
            routine: routine.id,
        }));
}

function getTriggerContext(context: QueryContext, trigger: RowTrigger, routine: SqlDeclaration): QueryContext {
    const { name, id, relation, event, origin, arguments: triggerArguments, fields } = trigger;
    const caller = { trigger, routine, name: `trigger ${name} on ${relation.name} for ${event}`, id: String(id) };
    const query = getRoutineContext(context, routine);
    const constants = {
        tg_op: event,
        tg_name: name,
        tg_table_name: listIdentifiers(relation.name).at(-1) ?? relation.name,
        tg_table_schema: relation.schema,
        tg_nargs: String(triggerArguments.length),
        tg_level: fields.row === true ? 'ROW' : 'STATEMENT',
        tg_when: TRIGGER_TIMING[fields.timing ?? 0] ?? 'AFTER',
    };
    for (const [key, text] of Object.entries(constants)) query.values.set(key, { text, origin: () => origin });
    query.values.set('tg_argv', { elements: triggerArguments, lower: 0 });
    return { ...query, mode: 'trigger', caller };
}

async function checkTriggerBody(
    context: QueryContext,
    trigger: RowTrigger,
    declaration: SqlDeclaration,
    statement: DependencyStep['statement'],
): Promise<void> {
    const query = getTriggerContext(context, trigger, declaration);
    context.trace.state.triggers.set(String(trigger.id), trigger);
    checkTriggerColumns(query);
    for (const use of listSqlUses(statement)) {
        if (use.kind === 'field') checkTriggerField(query, use);
    }
    if (declaration.body !== undefined) await checkRoutineQueries(query, declaration.body);
}

export async function checkTrigger(context: QueryContext, step: DependencyStep): Promise<void> {
    const { statement } = step;
    if (statement.kind !== 'CreateTrigStmt') {
        dropTriggers(context, step);
        return;
    }
    const { fields } = statement;
    const relation = getTriggerRelation(context, step, fields);
    const name = getSqlName(fields.funcname);
    const origin = findNameOrigin(step, name);
    const lookup = buildLookup({ kind: 'function', name, exact: true, arguments: [] }, origin, context.search);
    const { declaration } = checkLookup(context, lookup);
    if (declaration === undefined || relation === undefined) return;
    if (declaration.returns !== 'trigger') {
        reportDependency(context, origin, DEPENDENCY_RULES.signature, {
            target: name,
            message: `${name}(), which must return trigger.`,
        });
        return;
    }
    const triggers = listTriggerEvents(context, step, declaration, relation);
    for (const trigger of triggers) await checkTriggerBody(context, trigger, declaration, statement);
}

export async function checkReplacement(context: QueryContext, routine: SqlDeclaration): Promise<void> {
    const { state } = context.trace;
    for (const trigger of state.triggers.values()) {
        if (trigger.routine !== routine.id || routine.body === undefined) continue;
        forgetBody(state, trigger.id);
        await checkRoutineQueries(getTriggerContext(context, trigger, routine), routine.body);
    }
}
