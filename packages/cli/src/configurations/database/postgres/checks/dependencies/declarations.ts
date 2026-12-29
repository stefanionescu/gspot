import { findValueAt } from '#cli/system/tables.ts';
import type {Node} from '@pgsql/types';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { SqlOrigin, SqlStatement } from '#cli/types/parsers/sql.ts';
import { EXTENSION_MEMBERS } from '#cli/config/configurations/postgres/builtins.ts';
import { DEPENDENCY_RULES } from '#cli/config/configurations/postgres/dependencies.ts';
import { PUBLIC_SCHEMA, SEARCH_PATH_SETTING } from '#cli/config/configurations/postgres/schema.ts';
import { listParameters } from '#cli/configurations/database/postgres/checks/dependencies/calls.ts';
import { getRoutineAccess } from '#cli/configurations/database/postgres/checks/dependencies/privileges.ts';
import { listKeyColumns, listConstraints } from '#cli/configurations/database/postgres/checks/schema/constraints.ts';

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
    formatSite,
    buildLookup,
    checkLookup,
    findDependency,
    reportDependency,
    describeDeclaration,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import {
    getSqlName,
    getTypeName,
    getNodeTarget,
    getSearchPath,
    findNameOrigin,
    listIdentifiers,
    getRelationName,
    quoteIdentifier,
    getRoutineTarget,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';

function getColumnTypes(nodes: Node[] | undefined): Map<string, string> | undefined {
    if (listNodeFields(nodes, 'TableLikeClause').length > 0) return undefined;
    const columns = listNodeFields(nodes, 'ColumnDef');
    return new Map(columns.map((column) => [column.colname ?? '', getTypeName(column.typeName)]));
}

function getDeclaration(statement: SqlStatement): SqlTarget | undefined {
    switch (statement.kind) {
        case 'CreateSchemaStmt': {
            return {
                kind: 'schema',
                name: quoteIdentifier(statement.fields.schemaname ?? statement.fields.authrole?.rolename ?? ''),
            };
        }
        case 'CreateFunctionStmt': {
            return {
                kind: statement.fields.is_procedure === true ? 'procedure' : 'function',
                name: getSqlName(statement.fields.funcname),
            };
        }
        case 'CreateStmt': {
            return { kind: 'relation', name: getRelationName(statement.fields.relation ?? {}) };
        }
        case 'CreateTableAsStmt': {
            return { kind: 'relation', name: getRelationName(statement.fields.into?.rel ?? {}) };
        }
        case 'ViewStmt': {
            return { kind: 'relation', name: getRelationName(statement.fields.view ?? {}) };
        }
        case 'CreateSeqStmt': {
            return { kind: 'sequence', name: getRelationName(statement.fields.sequence ?? {}) };
        }
        case 'CompositeTypeStmt': {
            return { kind: 'type', name: getRelationName(statement.fields.typevar ?? {}) };
        }
        case 'CreateDomainStmt': {
            return { kind: 'type', name: getSqlName(statement.fields.domainname) };
        }
        case 'CreateEnumStmt':
        case 'CreateRangeStmt': {
            return { kind: 'type', name: getSqlName(statement.fields.typeName) };
        }
        case 'CreateExtensionStmt': {
            return { kind: 'extension', name: statement.fields.extname ?? '' };
        }
        default: {
            return undefined;
        }
    }
}

// A call can acquire a target while its caller is still live. Keep the first
// missing reference as an observation even after its graph edge is attached.
function connectCalls(state: DependencyState, declaration: SqlDeclaration): void {
    const waiting = state.unbound.get(declaration.name);
    if (waiting === undefined) return;
    for (const call of waiting) {
        const match = findDependency(call.lookup, state);
        if (match.declaration === undefined) continue;
        state.calls.push({ ...call, to: match.declaration.id });
        for (const name of call.lookup.names) {
            const rest = state.unbound.get(name)?.filter((entry) => entry !== call) ?? [];
            if (rest.length === 0) state.unbound.delete(name);
            else state.unbound.set(name, rest);
        }
    }
}

function saveDeclaration(context: QueryContext, declaration: SqlDeclaration): void {
    const { trace } = context;
    replaceDeclaration(trace.state, declaration);
    connectCalls(trace.state, declaration);
    const sites = trace.sites.get(declaration.name) ?? [];
    sites.push({ step: trace.step, declaration });
    trace.sites.set(declaration.name, sites);
}

function installExtension(context: QueryContext, step: DependencyStep, declaration: SqlDeclaration): void {
    if (step.statement.kind !== 'CreateExtensionStmt') return;
    const option = listNodeFields(step.statement.fields.options, 'DefElem').find(({ defname }) => defname === 'schema');
    const schema = findValueAt(option?.arg, ['String', 'sval']);
    const folder = quoteIdentifier(typeof schema === 'string' ? schema : (context.search?.[0] ?? PUBLIC_SCHEMA));
    for (const entry of EXTENSION_MEMBERS[declaration.name] ?? []) {
        const name = entry.includes('.') ? entry : `${folder}.${entry}`;
        context.trace.state.extensions.set(name, declaration.name);
        const sites = context.trace.sites.get(name) ?? [];
        sites.push({ declaration: { ...declaration, name }, step: context.trace.step });
        context.trace.sites.set(name, sites);
    }
}

function findPrevious(
    context: QueryContext,
    step: DependencyStep,
    declaration: SqlDeclaration,
): SqlDeclaration | undefined {
    const { trace } = context;
    const previous = trace.state.declarations
        .get(declaration.name)
        ?.find(
            (each) => each.kind === declaration.kind && describeDeclaration(each) === describeDeclaration(declaration),
        );
    if (previous === undefined) return undefined;
    const fields = step.statement.fields;
    if ('if_not_exists' in fields && fields.if_not_exists) return previous;
    if (!('replace' in fields && fields.replace)) {
        const target = describeDeclaration(declaration);
        reportDependency(context, step.origin, DEPENDENCY_RULES.duplicate, {
            target,
            message: `a second definition of ${target}. The first is at ${formatSite(previous.origin)}.`,
        });
        return previous;
    }
    forgetBody(trace.state, previous.id);
    return undefined;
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
    const base = next.name ?? listIdentifiers(declaration.name).at(-1)!;
    const name =
        declaration.kind === 'schema' ? quoteIdentifier(base) : `${quoteIdentifier(schema)}.${quoteIdentifier(base)}`;
    removeDeclaration(context.trace.state, declaration, origin);
    saveDeclaration(context, { ...declaration, name, schema, origin });
}

function changeNames(context: QueryContext, step: DependencyStep): void {
    const { statement, origin } = step;
    if (statement.kind !== 'RenameStmt' && statement.kind !== 'AlterObjectSchemaStmt') return;
    const kind = statement.kind === 'RenameStmt' ? statement.fields.renameType : statement.fields.objectType;
    const { relation, object: declaration } = statement.fields;
    const next =
        statement.kind === 'RenameStmt' ? { name: statement.fields.newname } : { schema: statement.fields.newschema };
    const target = getNodeTarget(declaration === undefined ? { RangeVar: relation ?? {} } : declaration, kind);
    const { state } = context.trace;
    if (kind === 'OBJECT_SCHEMA' && statement.kind === 'RenameStmt') {
        const previous = statement.fields.subname;
        for (const entry of [...state.declarations.values()].flat()) {
            if (entry.kind === 'schema' && entry.name === quoteIdentifier(previous ?? ''))
                renameDeclaration(context, entry, next, origin);
            else if (entry.schema === previous) renameDeclaration(context, entry, { schema: next.name }, origin);
        }
        return;
    }
    if (target === undefined) return;
    const result = checkLookup(context, buildLookup(target, origin, context.search));
    if (result.declaration !== undefined) renameDeclaration(context, result.declaration, next, origin);
}

function dropDeclaration(context: QueryContext, declaration: SqlDeclaration, origin: SqlOrigin): void {
    const { state } = context.trace;
    removeDeclaration(state, declaration, origin);
    forgetBody(state, declaration.id);
    state.actions = state.actions.filter(
        (action) => action.child !== declaration.id && action.parent !== declaration.id,
    );
    for (const [key, trigger] of state.triggers) {
        if (trigger.routine === declaration.id || trigger.relation.id === declaration.id) state.triggers.delete(key);
    }
    if (declaration.kind === 'extension') {
        for (const [name, extension] of state.extensions)
            if (extension === declaration.name) state.extensions.delete(name);
    }
    if (declaration.kind !== 'schema') return;
    for (const entry of [...state.declarations.values()].flat()) {
        if (quoteIdentifier(entry.schema) === declaration.name) dropDeclaration(context, entry, origin);
    }
}

export function getPrimaryColumns(nodes: Node[] | undefined): string[] | undefined {
    const primary = listConstraints(nodes).find(({ node }) => node.contype === 'CONSTR_PRIMARY');
    return primary === undefined ? undefined : listKeyColumns(primary.node, primary.column);
}

export function getRoutinePath(options: Node[] | undefined, search: string[] | null): string[] | null | undefined {
    let path: string[] | null | undefined;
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

export function declareSql(
    context: QueryContext,
    step: DependencyStep,
    body?: RoutineBody,
): SqlDeclaration | undefined {
    const { statement, origin } = step;
    const target = getDeclaration(statement);
    if (target === undefined) return undefined;
    const { trace, search } = context;
    const { state } = trace;
    const isGlobal = target.kind === 'schema' || target.kind === 'extension';
    const identifiers = listIdentifiers(target.name);
    const schema = isGlobal ? '' : (identifiers.at(-2) ?? search?.[0] ?? PUBLIC_SCHEMA);
    const name = isGlobal || identifiers.length > 1 ? target.name : `${quoteIdentifier(schema)}.${target.name}`;
    const routine = statement.kind === 'CreateFunctionStmt' ? statement : undefined;
    const parameters = routine === undefined ? [] : listParameters(routine);
    const previous = state.declarations
        .get(name)
        ?.find(
            (each) =>
                each.kind === target.kind &&
                each.parameters.length === parameters.length &&
                each.parameters.every((parameter, index) => parameter.type === parameters[index]?.type),
        );
    const declaration: SqlDeclaration = {
        name,
        schema,
        kind: target.kind,
        origin,
        id: previous?.id ?? trace.nextId++,
        parameters,
        returns: getTypeName(routine?.fields.returnType),
        body,
        creator: previous === undefined ? state.role.current : previous.creator,
        primary: statement.kind === 'CreateStmt' ? getPrimaryColumns(statement.fields.tableElts) : undefined,
        fields: statement.kind === 'CreateStmt' ? getColumnTypes(statement.fields.tableElts) : undefined,
        search: getRoutinePath(routine?.fields.options, search),
        access: previous?.access ?? (routine === undefined ? new Map() : getRoutineAccess(state, schema)),
        accessSite: previous?.accessSite,
    };
    if (previous !== undefined && findPrevious(context, step, declaration) !== undefined) return undefined;
    saveDeclaration(context, declaration);
    installExtension(context, step, declaration);
    return declaration;
}

export function changeDeclarations(context: QueryContext, step: DependencyStep): void {
    const { statement, origin } = step;
    if (statement.kind === 'AlterFunctionStmt' && statement.fields.func !== undefined) {
        const target = getRoutineTarget(statement.fields.func, statement.fields.objtype);
        const { declaration } = checkLookup(context, buildLookup(target, origin, context.search));
        if (declaration !== undefined) {
            const search = getRoutinePath(statement.fields.actions, context.search);
            if (
                search !== undefined ||
                statement.fields.actions?.some((entry) => 'DefElem' in entry && entry.DefElem.defname === 'set')
            )
                replaceDeclaration(context.trace.state, { ...declaration, search });
        }
    }
    if (statement.kind !== 'DropStmt') {
        changeNames(context, step);
        return;
    }
    const { objects: declarations, removeType, missing_ok: optional } = statement.fields;
    for (const node of declarations ?? []) {
        const target = getNodeTarget(node, removeType);
        if (target === undefined) continue;
        const lookup = buildLookup(target, findNameOrigin(step, target.name), context.search);
        const { declaration } =
            optional === true ? findDependency(lookup, context.trace.state) : checkLookup(context, lookup);
        if (declaration !== undefined) dropDeclaration(context, declaration, origin);
    }
}
