import type { SqlStatement } from '#cli/types/parsers.ts';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import type { Node, DefElem, RoleSpec, TypeName, GrantStmt, ObjectWithArgs, VariableSetStmt } from '@pgsql/types';
import type { Migration, SchemaState, DatabaseFunction, StatementApplier } from '#cli/types/configurations/database.ts';

import {
    PUBLIC_SCHEMA,
    CALL_PRIVILEGE,
    FUNCTION_KINDS,
    BUILT_IN_SCHEMA,
    SCHEMA_NAME_INDEX,
    SEARCH_PATH_SETTING,
    TRIGGER_RETURN_TYPES,
} from '#cli/config/configurations/postgres/schema.ts';

function qualifyFunction(names: Node[] | undefined): [string, string] {
    const path = listNodeFields(names, 'String').map(({ sval = '' }) => sval);
    const [schema = PUBLIC_SCHEMA, name = ''] =
        path.length === 1 ? [PUBLIC_SCHEMA, ...path] : path.slice(SCHEMA_NAME_INDEX);
    return [schema, name];
}

/**
Build the key of a function from its name and its argument types. The grammar puts `pg_catalog` before the SQL spelling
of a built-in type, such as `integer`, and not before its catalog name, such as `int4`, so the key leaves it out.
*/
function buildFunctionKey(names: Node[] | undefined, parameters: Array<TypeName | undefined>): string {
    return JSON.stringify([
        qualifyFunction(names),
        parameters.map((parameter) => {
            const path = listNodeFields(parameter?.names, 'String').map(({ sval = '' }) => sval);
            return [path[0] === BUILT_IN_SCHEMA ? path.slice(1) : path, (parameter?.arrayBounds?.length ?? 0) > 0];
        }),
    ]);
}

/**
List the keys of the functions that a statement names. A name without an argument list names the one function of that
name, so it reaches each overload that the replay knows from a definition or a GRANT ALL. A function that the replay
does not know keys as one without arguments.
*/
function listFunctionKeys(
    state: SchemaState,
    { objname, objargs, args_unspecified: isNameOnly }: ObjectWithArgs,
): string[] {
    const key = buildFunctionKey(objname, listNodeFields(objargs, 'TypeName'));
    if (isNameOnly !== true) return [key];
    const qualified = qualifyFunction(objname);
    const granted = state.grantAllStatements
        .keys()
        .filter((target) => target.startsWith(`${qualified[0]}.`))
        .map((target) => target.slice(qualified[0].length + 1));
    const start = `[${JSON.stringify(qualified)},`;
    const overloads = [...new Set([...state.functions.keys(), ...granted])].filter((functionKey) =>
        functionKey.startsWith(start),
    );
    return overloads.length === 0 ? [key] : overloads;
}

function buildDatabaseFunction(
    names: Node[] | undefined,
    migration: Migration,
    statement: SqlStatement,
): DatabaseFunction {
    const [schema, name] = qualifyFunction(names);
    return {
        migration,
        statement,
        schema,
        name: `${schema}.${name}`,
        definer: false,
        settings: new Map(),
        volatility: undefined,
        strict: false,
        trigger: false,
        definition: undefined,
        callableByPublic: false,
        grants: [],
    };
}

function listInputTypes(statement: SqlStatement<'CreateFunctionStmt'>): Array<TypeName | undefined> {
    return listNodeFields(statement.fields.parameters, 'FunctionParameter')
        .filter(({ mode }) => mode !== 'FUNC_PARAM_OUT' && mode !== 'FUNC_PARAM_TABLE')
        .map(({ argType }) => argType);
}

/**
Read the privileges of a new function. CREATE OR REPLACE keeps those of the function it replaces, and a new function
takes the default privileges of its schema.
*/
function readCreatedAccess(
    state: SchemaState,
    key: string,
    schema: string,
): Pick<DatabaseFunction, 'callableByPublic' | 'grants'> {
    const replaced = state.functions.get(key);
    if (replaced !== undefined) return { callableByPublic: replaced.callableByPublic, grants: replaced.grants };
    const { global, schemas } = state.publicCallDefaults;
    return { callableByPublic: global || schemas.has(schema), grants: [] };
}

/**
Apply one SET or RESET clause to the settings of a function. A RESET, and a SET to DEFAULT, remove the setting. A
SET ... FROM CURRENT copies the value of the session that runs the migration, which the replay cannot read.
*/
function setFunctionSetting(settings: DatabaseFunction['settings'], { kind, name = '', args }: VariableSetStmt): void {
    switch (kind) {
        case 'VAR_RESET_ALL': {
            settings.clear();
            break;
        }
        case 'VAR_SET_CURRENT': {
            settings.set(name, undefined);
            break;
        }
        case 'VAR_SET_VALUE': {
            settings.set(
                name,
                // An integer constant of 0 leaves out its value.
                listNodeFields(args, 'A_Const').map(({ sval, fval, ival }) =>
                    ival === undefined ? (sval?.sval ?? fval?.fval ?? '') : String(ival.ival ?? 0),
                ),
            );
            break;
        }
        default: {
            settings.delete(name);
        }
    }
}

/**
Apply a SECURITY or a SET clause, which choose the role and the settings that a call runs with. Tell whether the clause
changed the security or the search path.
*/
function setFunctionContext(target: DatabaseFunction, action: DefElem): boolean {
    if (action.defname === 'security') {
        target.definer = findNodeFields(action.arg, 'Boolean')?.boolval === true;
        return true;
    }
    const setting = findNodeFields(action.arg, 'VariableSetStmt');
    if (setting === undefined || action.defname !== 'set') return false;
    setFunctionSetting(target.settings, setting);
    return setting.kind === 'VAR_RESET_ALL' || setting.name === SEARCH_PATH_SETTING;
}

function setFunctionCalls(target: DatabaseFunction, action: DefElem): void {
    if (action.defname === 'volatility') target.volatility = findNodeFields(action.arg, 'String')?.sval;
    else if (action.defname === 'strict') target.strict = findNodeFields(action.arg, 'Boolean')?.boolval === true;
}

function listGrantedFunctions(grant: GrantStmt, state: SchemaState): DatabaseFunction[] {
    const defined = state.functions.values().toArray();
    if (grant.targtype === 'ACL_TARGET_ALL_IN_SCHEMA') {
        const schemas = new Set(listNodeFields(grant.objects, 'String').map(({ sval = '' }) => sval));
        return defined.filter(({ schema }) => schemas.has(schema));
    }
    return listNodeFields(grant.objects, 'ObjectWithArgs').flatMap((granted) =>
        listFunctionKeys(state, granted).flatMap((key) => state.functions.get(key) ?? []),
    );
}

function applyGrantee(
    target: DatabaseFunction,
    grantee: RoleSpec,
    { isGrant, ...location }: { isGrant: boolean; migration: Migration; statement: SqlStatement },
): void {
    if (grantee.roletype === 'ROLESPEC_PUBLIC') target.callableByPublic = isGrant;
    const role = grantee.rolename;
    if (role === undefined) return;
    target.grants = target.grants.filter((granted) => granted.role !== role);
    if (isGrant) target.grants.push({ role, ...location });
}

function listDefaultSchemas(options: Node[] | undefined): string[] {
    const option = listNodeFields(options, 'DefElem').find(({ defname }) => defname === 'schemas');
    return listNodeFields(findNodeFields(option?.arg, 'List')?.items, 'String').map(({ sval = '' }) => sval);
}

export function grantsCall(grant: GrantStmt): boolean {
    if (!FUNCTION_KINDS.has(grant.objtype ?? '')) return false;
    const privileges = listNodeFields(grant.privileges, 'AccessPriv');
    return grant.privileges === undefined || privileges.some(({ priv_name: name }) => name === CALL_PRIVILEGE);
}

/**
List the keys of the GRANT ALL statements on the functions that a statement names: the schema and a dot, then the
function key, so that a REVOKE on all functions of the schema and a DROP SCHEMA find them by prefix.
*/
export function listFunctionGrantKeys(state: SchemaState, routine: ObjectWithArgs): string[] {
    const [schema] = qualifyFunction(routine.objname);
    return listFunctionKeys(state, routine).map((key) => `${schema}.${key}`);
}

/**
Move a function that ALTER FUNCTION renames or moves to another schema, with its grants.
*/
export function moveFunctions(
    state: SchemaState,
    { object, newname, newschema }: { object?: Node; newname?: string; newschema?: string },
): void {
    const routine = findNodeFields(object, 'ObjectWithArgs');
    if (routine === undefined) return;
    const [schema, name] = qualifyFunction(routine.objname);
    const movedSchema = newschema ?? schema;
    const path = [movedSchema, newname ?? name];
    const start = `[${JSON.stringify([schema, name])},`;
    for (const key of listFunctionKeys(state, routine)) {
        const movedKey = `[${JSON.stringify(path)},${key.slice(start.length)}`;
        const defined = state.functions.get(key);
        state.functions.delete(key);
        if (defined !== undefined)
            state.functions.set(movedKey, { ...defined, schema: movedSchema, name: path.join('.') });
        const grants = state.grantAllStatements.get(`${schema}.${key}`);
        state.grantAllStatements.delete(`${schema}.${key}`);
        if (grants !== undefined) state.grantAllStatements.set(`${movedSchema}.${movedKey}`, grants);
    }
}

export const applyCreateFunction: StatementApplier<'CreateFunctionStmt'> = (statement, state, migration) => {
    const key = buildFunctionKey(statement.fields.funcname, listInputTypes(statement));
    const base = buildDatabaseFunction(statement.fields.funcname, migration, statement);
    const returned = listNodeFields(statement.fields.returnType?.names, 'String').at(-1)?.sval ?? '';
    const created: DatabaseFunction = {
        ...base,
        ...readCreatedAccess(state, key, base.schema),
        trigger: TRIGGER_RETURN_TYPES.has(returned),
        definition: { migration, statement },
    };
    for (const option of listNodeFields(statement.fields.options, 'DefElem')) {
        setFunctionContext(created, option);
        setFunctionCalls(created, option);
    }
    state.functions.set(key, created);
};

/**
Apply an ALTER FUNCTION. A function that no migration creates has unknown privileges, so the replay grants it nothing.
*/
export const applyAlterFunction: StatementApplier<'AlterFunctionStmt'> = (statement, state, migration) => {
    const { func } = statement.fields;
    const key = buildFunctionKey(func?.objname, listNodeFields(func?.objargs, 'TypeName'));
    const altered = state.functions.get(key) ?? buildDatabaseFunction(func?.objname, migration, statement);
    for (const action of listNodeFields(statement.fields.actions, 'DefElem')) {
        setFunctionCalls(altered, action);
        if (!setFunctionContext(altered, action)) continue;
        altered.migration = migration;
        altered.statement = statement;
    }
    state.functions.set(key, altered);
};

/**
Apply a GRANT or REVOKE of EXECUTE on functions: to PUBLIC, it sets whether every role can call them, and to a named
role, it adds or removes that role's grant.
*/
export const applyFunctionGrant: StatementApplier<'GrantStmt'> = (statement, state, migration) => {
    const grant = statement.fields;
    if (!grantsCall(grant)) return;
    const grantees = listNodeFields(grant.grantees, 'RoleSpec');
    for (const target of listGrantedFunctions(grant, state))
        for (const grantee of grantees)
            applyGrantee(target, grantee, { isGrant: grant.is_grant === true, migration, statement });
};

export const applyDefaultFunctionPrivileges: StatementApplier<'AlterDefaultPrivilegesStmt'> = (statement, state) => {
    const { options, action } = statement.fields;
    if (action === undefined || !grantsCall(action)) return;
    if (!listNodeFields(action.grantees, 'RoleSpec').some(({ roletype }) => roletype === 'ROLESPEC_PUBLIC')) return;
    const schemas = listDefaultSchemas(options);
    const isGrant = action.is_grant === true;
    if (schemas.length === 0) state.publicCallDefaults.global = isGrant;
    for (const schema of schemas) {
        if (isGrant) state.publicCallDefaults.schemas.add(schema);
        else state.publicCallDefaults.schemas.delete(schema);
    }
};

export function dropFunctions(statement: SqlStatement<'DropStmt'>, state: SchemaState): void {
    for (const dropped of listNodeFields(statement.fields.objects, 'ObjectWithArgs')) {
        const [schema] = qualifyFunction(dropped.objname);
        for (const key of listFunctionKeys(state, dropped)) {
            state.functions.delete(key);
            state.grantAllStatements.delete(`${schema}.${key}`);
        }
    }
}
