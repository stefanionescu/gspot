import type { Node } from '@pgsql/types';
import { findValueAt } from '#cli/system/tables.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { SqlOrigin, SqlStatement, SqlNodeFields } from '#cli/types/parsers/sql.ts';
import { PUBLIC_SCHEMA, SEARCH_PATH_SETTING } from '#cli/config/configurations/postgres/schema.ts';
import { getTableColumns } from '#cli/configurations/database/postgres/checks/dependencies/tables.ts';
import { DEPENDENCY_RULES, EXTENSION_MEMBERS } from '#cli/config/configurations/postgres/dependencies.ts';
import { getRoutineAccess } from '#cli/configurations/database/postgres/checks/dependencies/privileges.ts';

import {
    forgetBody,
    replaceDeclaration,
} from '#cli/configurations/database/postgres/checks/dependencies/transactions.ts';
import type {
    SqlTarget,
    RoutineBody,
    QueryContext,
    DependencyStep,
    SqlDeclaration,
    DependencyState,
} from '#cli/types/configurations/postgres/dependencies.ts';
import {
    getSearchPath,
    findNameOrigin,
    listIdentifiers,
    quoteIdentifier,
    getCreatedTarget,
    getDeclarationName,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import {
    formatSite,
    buildLookup,
    checkLookup,
    getNodeTarget,
    getRoutineType,
    listParameters,
    matchDependency,
    getRoutineTarget,
    reportDependency,
    formatDeclaration,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';

// A call can acquire a target while its caller is still live. Keep the first
// missing reference as an observation even after its graph edge is attached.
function connectCalls(state: DependencyState, declaration: SqlDeclaration): void {
    const waiting = state.unbound.get(declaration.name);
    if (waiting === undefined) return;
    for (const call of waiting) {
        const match = matchDependency(call.lookup, state);
        if (match.declaration === undefined) continue;
        state.calls.push({ ...call, to: match.declaration.id });
        for (const name of call.lookup.names) {
            const rest = state.unbound.get(name)?.filter((entry) => entry !== call) ?? [];
            if (rest.length === 0) state.unbound.delete(name);
            else state.unbound.set(name, rest);
        }
    }
}

function recordDeclaration(context: QueryContext, declaration: SqlDeclaration): void {
    const { trace } = context;
    replaceDeclaration(trace.state, declaration);
    connectCalls(trace.state, declaration);
    const sites = trace.sites.get(declaration.name) ?? [];
    sites.push({ step: trace.step, declaration });
    trace.sites.set(declaration.name, sites);
}

function getExtensionSchema(fields: SqlNodeFields['CreateExtensionStmt'], search: string[] | null): string {
    const option = listNodeFields(fields.options, 'DefElem').find(({ defname }) => defname === 'schema');
    const schema = findValueAt(option?.arg, ['String', 'sval']);
    return quoteIdentifier(typeof schema === 'string' ? schema : (search?.[0] ?? PUBLIC_SCHEMA));
}

function installExtension(context: QueryContext, step: DependencyStep, declaration: SqlDeclaration): void {
    if (step.statement.kind !== 'CreateExtensionStmt') return;
    const schema = getExtensionSchema(step.statement.fields, context.search);
    const members = EXTENSION_MEMBERS[declaration.name];
    if (members === undefined) return;
    for (const [entry, kind] of Object.entries(members)) {
        const name = entry.includes('.') ? entry : `${schema}.${entry}`;
        context.trace.state.extensions.set(name, { extension: declaration.name, kind });
        const sites = context.trace.sites.get(name) ?? [];
        sites.push({ declaration: { ...declaration, name, kind }, step: context.trace.step, extension: true });
        context.trace.sites.set(name, sites);
    }
}

function canReplace(context: QueryContext, step: DependencyStep, previous: SqlDeclaration): boolean {
    const { fields } = step.statement;
    if ('if_not_exists' in fields && fields.if_not_exists) return false;
    if ('replace' in fields && fields.replace) {
        forgetBody(context.trace.state, previous.id);
        return true;
    }
    const target = formatDeclaration(previous);
    reportDependency(context, step.origin, DEPENDENCY_RULES.duplicate, {
        target,
        message: `a second definition of ${target}. The first is at ${formatSite(previous.origin)}.`,
    });
    return false;
}

function removeDeclaration(state: DependencyState, declaration: SqlDeclaration, origin: SqlOrigin): void {
    const { name, id } = declaration;
    const others = state.declarations.get(name)?.filter((each) => each.id !== id) ?? [];
    if (others.length === 0) state.declarations.delete(name);
    else state.declarations.set(name, others);
    state.dropped.set(name, origin);
}

function renameDeclaration(
    context: QueryContext,
    declaration: SqlDeclaration,
    next: { schema?: string | undefined; name?: string | undefined },
    origin: SqlOrigin,
): void {
    const schema = next.schema ?? declaration.schema;
    const base = next.name ?? listIdentifiers(declaration.name).at(-1);
    if (base === undefined) return;
    const name =
        declaration.kind === 'schema' ? quoteIdentifier(base) : `${quoteIdentifier(schema)}.${quoteIdentifier(base)}`;
    removeDeclaration(context.trace.state, declaration, origin);
    recordDeclaration(context, { ...declaration, name, schema, origin });
}

function renameSchema(context: QueryContext, origin: SqlOrigin, previous: string, name: string): void {
    const entries = context.trace.state.declarations
        .values()
        .flatMap((group) => group)
        .toArray();
    for (const entry of entries) {
        if (entry.kind === 'schema' && entry.name === quoteIdentifier(previous))
            renameDeclaration(context, entry, { name }, origin);
        else if (entry.schema === previous) renameDeclaration(context, entry, { schema: name }, origin);
    }
}

function changeNames(context: QueryContext, { statement, origin }: DependencyStep): void {
    if (statement.kind !== 'RenameStmt' && statement.kind !== 'AlterObjectSchemaStmt') return;
    const kind = statement.kind === 'RenameStmt' ? statement.fields.renameType : statement.fields.objectType;
    if (kind === 'OBJECT_SCHEMA' && statement.kind === 'RenameStmt') {
        const { subname, newname } = statement.fields;
        if (subname !== undefined && newname !== undefined) renameSchema(context, origin, subname, newname);
        return;
    }
    moveTarget(context, statement, origin, kind);
}

function moveTarget(
    context: QueryContext,
    statement: SqlStatement<'RenameStmt' | 'AlterObjectSchemaStmt'>,
    origin: SqlOrigin,
    kind: string | undefined,
): void {
    const { relation, object: subject } = statement.fields;
    const node = subject ?? (relation === undefined ? undefined : { RangeVar: relation });
    if (node === undefined) return;
    const target = getNodeTarget(context, node, kind);
    if (target === undefined) return;
    const { declaration } = checkLookup(context, buildLookup(target, origin, context.search));
    if (declaration === undefined) return;
    const next =
        statement.kind === 'RenameStmt' ? { name: statement.fields.newname } : { schema: statement.fields.newschema };
    renameDeclaration(context, declaration, next, origin);
}

function removeDependents(state: DependencyState, declaration: SqlDeclaration): void {
    state.actions = state.actions.filter(
        (action) => action.child !== declaration.id && action.parent !== declaration.id,
    );
    for (const [key, trigger] of state.triggers) {
        if (trigger.routine !== declaration.id && trigger.relation.id !== declaration.id) continue;
        state.triggers.delete(key);
        state.pending.delete(trigger.id);
        forgetBody(state, trigger.id);
    }
    if (declaration.kind !== 'extension') return;
    for (const [name, member] of state.extensions)
        if (member.extension === declaration.name) state.extensions.delete(name);
}

function dropDeclaration(context: QueryContext, declaration: SqlDeclaration, origin: SqlOrigin): void {
    const { state } = context.trace;
    removeDeclaration(state, declaration, origin);
    forgetBody(state, declaration.id);
    removeDependents(state, declaration);
    if (declaration.kind !== 'schema') return;
    const members = state.declarations
        .values()
        .flatMap((group) => group)
        .filter((entry) => quoteIdentifier(entry.schema) === declaration.name)
        .toArray();
    for (const member of members) dropDeclaration(context, member, origin);
}

function findPrevious(
    state: DependencyState,
    target: SqlTarget,
    parameters: SqlDeclaration['parameters'],
): SqlDeclaration | undefined {
    const entries = state.declarations.get(target.name);
    if (entries === undefined || parameters.some(({ type }) => type === '?')) return undefined;
    return entries.find(
        (each) =>
            each.kind === target.kind &&
            each.parameters.length === parameters.length &&
            each.parameters.every((parameter, index) => parameter.type === parameters[index]?.type),
    );
}

function getRoutinePath(
    options: Node[] | undefined,
    search: string[] | null,
    previous?: string[] | null,
): string[] | null | undefined {
    let path = previous;
    for (const option of listNodeFields(options, 'DefElem')) {
        const setting =
            option.arg !== undefined && 'VariableSetStmt' in option.arg ? option.arg.VariableSetStmt : undefined;
        if (setting === undefined) continue;
        if (setting.kind === 'VAR_RESET_ALL') path = undefined;
        if (setting.name === SEARCH_PATH_SETTING)
            path = setting.kind === 'VAR_RESET' ? undefined : getSearchPath(setting, search);
    }
    return path;
}

function getRoutineProperties(
    statement: SqlStatement,
    context: QueryContext,
    schema: string,
    previous: SqlDeclaration | undefined,
) {
    const { state } = context.trace;
    const owner = previous === undefined ? state.role.current : previous.creator;
    const rights = { creator: owner, accessSite: previous?.accessSite };
    if (statement.kind !== 'CreateFunctionStmt')
        return { ...rights, access: previous?.access ?? new Map<string, boolean>() };
    const { returnType, options } = statement.fields;
    return {
        ...rights,
        access: previous?.access ?? getRoutineAccess(state, schema),
        returns: getRoutineType(context, returnType),
        search: getRoutinePath(options, context.search),
    };
}

function alterRoutine(
    context: QueryContext,
    origin: SqlOrigin,
    { func, objtype, actions }: SqlNodeFields['AlterFunctionStmt'],
): void {
    const target = getRoutineTarget(context, func, objtype);
    if (target === undefined) return;
    const { declaration } = checkLookup(context, buildLookup(target, origin, context.search));
    if (declaration === undefined) return;
    const search = getRoutinePath(actions, context.search, declaration.search);
    if (search !== declaration.search) replaceDeclaration(context.trace.state, { ...declaration, search });
}

export function declareSql(
    context: QueryContext,
    step: DependencyStep,
    body?: RoutineBody,
): SqlDeclaration | undefined {
    const { statement, origin } = step;
    const target = getCreatedTarget(statement);
    if (target === undefined) return undefined;
    const { trace, search } = context;
    const { state } = trace;
    const { name, schema } = getDeclarationName(target, search);
    const parameters =
        statement.kind === 'CreateFunctionStmt' ? listParameters(context, statement.fields.parameters) : [];
    const previous = findPrevious(state, { ...target, name }, parameters);
    if (previous !== undefined && !canReplace(context, step, previous)) return undefined;
    const properties = getRoutineProperties(statement, context, schema, previous);
    const declaration: SqlDeclaration = {
        name,
        schema,
        kind: target.kind,
        origin,
        id: previous?.id ?? trace.nextId++,
        parameters,
        body,
        ...getTableColumns(statement),
        ...properties,
    };
    recordDeclaration(context, declaration);
    installExtension(context, step, declaration);
    return declaration;
}

export function changeDeclarations(context: QueryContext, step: DependencyStep): void {
    const { statement, origin } = step;
    if (statement.kind === 'AlterFunctionStmt') {
        alterRoutine(context, origin, statement.fields);
        return;
    }
    if (statement.kind !== 'DropStmt') {
        changeNames(context, step);
        return;
    }
    const { objects: targets = [], removeType: kind, missing_ok: optional } = statement.fields;
    for (const node of targets) {
        const target = getNodeTarget(context, node, kind);
        if (target === undefined) continue;
        const lookup = buildLookup(target, findNameOrigin(step, target.name), context.search);
        const result = optional === true ? matchDependency(lookup, context.trace.state) : checkLookup(context, lookup);
        if (result.declaration !== undefined) dropDeclaration(context, result.declaration, origin);
    }
}
