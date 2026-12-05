import type { SqlStatement } from '#cli/types/parsers.ts';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import { moveEntry } from '#cli/configurations/database/postgres/checks/schema/state.ts';
import type { Node, DefElem, RoleSpec, TypeName, GrantStmt, ObjectWithArgs, VariableSetStmt } from '@pgsql/types';

import {
    splitName,
    getRoleName,
    qualifyName,
    qualifyNameList,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type {
    Migration,
    SchemaState,
    FunctionMove,
    DatabaseFunction,
    StatementApplier,
} from '#cli/types/configurations/postgres.ts';
import {
    PUBLIC_ROLE,
    CALL_PRIVILEGE,
    FUNCTION_KINDS,
    BUILT_IN_SCHEMA,
    SEARCH_PATH_SETTING,
    TRIGGER_RETURN_TYPES,
} from '#cli/config/configurations/postgres/schema.ts';

/**
List the argument types of a function for its key. The grammar puts `pg_catalog` before the SQL spelling of a built-in
type, such as `integer`, and not before its catalog name, such as `int4`, so the key leaves it out.
*/
function listArgumentTypes(parameters: Array<TypeName | undefined>): string[] {
    return parameters.map((parameter) => {
        const path = listNodeFields(parameter?.names, 'String').map(({ sval = '' }) => sval);
        const type = (path[0] === BUILT_IN_SCHEMA ? path.slice(1) : path).join('.');
        return (parameter?.arrayBounds?.length ?? 0) > 0 ? `${type}[]` : type;
    });
}

// Overloads share a name, so the key of a function adds its argument types to the name.
function buildFunctionKey({ name, argumentTypes }: Pick<DatabaseFunction, 'name' | 'argumentTypes'>): string {
    return `${name}(${argumentTypes.join(',')})`;
}

function getSignature(routine: ObjectWithArgs | undefined): Pick<DatabaseFunction, 'name' | 'argumentTypes'> {
    return {
        name: qualifyNameList(routine?.objname),
        argumentTypes: listArgumentTypes(listNodeFields(routine?.objargs, 'TypeName')),
    };
}

/**
List the keys of the functions that a statement names. A name without an argument list names the one function of that
name, so it reaches each overload that the replay knows. A function that the replay does not know keys as one without
arguments.
*/
function listFunctionKeys(state: SchemaState, routine: ObjectWithArgs): string[] {
    const signature = getSignature(routine);
    if (routine.args_unspecified !== true) return [buildFunctionKey(signature)];
    const overloads = state.functions
        .entries()
        .filter(([, defined]) => defined.name === signature.name)
        .map(([key]) => key)
        .toArray();
    return overloads.length === 0 ? [buildFunctionKey(signature)] : overloads;
}

function buildDatabaseFunction(
    signature: Pick<DatabaseFunction, 'name' | 'argumentTypes'>,
    migration: Migration,
    statement: SqlStatement,
): DatabaseFunction {
    return {
        migration,
        statement,
        schema: splitName(signature.name)[0],
        ...signature,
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
Get the privileges of a new function. CREATE OR REPLACE keeps those of the function it replaces, and a new function
takes the default privileges of its schema.
*/
function getCreatedAccess(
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
    const role = getRoleName(grantee);
    if (role === PUBLIC_ROLE) {
        target.callableByPublic = isGrant;
        return;
    }
    target.grants = target.grants.filter((granted) => granted.role !== role);
    if (isGrant) target.grants.push({ role, ...location });
}

function listDefaultSchemas(options: Node[] | undefined): string[] {
    const option = listNodeFields(options, 'DefElem').find(({ defname }) => defname === 'schemas');
    return listNodeFields(findNodeFields(option?.arg, 'List')?.items, 'String').map(({ sval = '' }) => sval);
}

/**
Tell whether a GRANT or a REVOKE changes who may call functions. A REVOKE GRANT OPTION FOR leaves the privilege itself.
*/
function isCallGrant(grant: GrantStmt): boolean {
    if (!FUNCTION_KINDS.has(grant.objtype ?? '') || (grant.is_grant !== true && grant.grant_option === true))
        return false;
    const privileges = listNodeFields(grant.privileges, 'AccessPriv');
    return grant.privileges === undefined || privileges.some(({ priv_name: name }) => name === CALL_PRIVILEGE);
}

/**
Move a function that ALTER FUNCTION renames or moves to another schema.
*/
export function moveFunctions(state: SchemaState, { object, newname, newschema }: FunctionMove): void {
    const routine = findNodeFields(object, 'ObjectWithArgs');
    if (routine === undefined) return;
    const [schema, bareName] = splitName(qualifyNameList(routine.objname));
    const movedSchema = newschema ?? schema;
    const moved = qualifyName(movedSchema, newname ?? bareName);
    for (const key of listFunctionKeys(state, routine)) {
        const defined = state.functions.get(key);
        if (defined === undefined) continue;
        defined.schema = movedSchema;
        defined.name = moved;
        moveEntry(state.functions, key, buildFunctionKey(defined));
    }
}

export const applyCreateFunction: StatementApplier<'CreateFunctionStmt'> = (statement, state, migration) => {
    const signature = {
        name: qualifyNameList(statement.fields.funcname),
        argumentTypes: listArgumentTypes(listInputTypes(statement)),
    };
    const key = buildFunctionKey(signature);
    const base = buildDatabaseFunction(signature, migration, statement);
    const returned = splitName(qualifyNameList(statement.fields.returnType?.names))[1];
    const created: DatabaseFunction = {
        ...base,
        ...getCreatedAccess(state, key, base.schema),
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
    const signature = getSignature(statement.fields.func);
    const key = buildFunctionKey(signature);
    const altered = state.functions.get(key) ?? buildDatabaseFunction(signature, migration, statement);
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
    if (!isCallGrant(grant)) return;
    const grantees = listNodeFields(grant.grantees, 'RoleSpec');
    for (const target of listGrantedFunctions(grant, state))
        for (const grantee of grantees)
            applyGrantee(target, grantee, { isGrant: grant.is_grant === true, migration, statement });
};

export const applyDefaultFunctionPrivileges: StatementApplier<'AlterDefaultPrivilegesStmt'> = (statement, state) => {
    const { options, action } = statement.fields;
    if (action === undefined || !isCallGrant(action)) return;
    if (!listNodeFields(action.grantees, 'RoleSpec').some((grantee) => getRoleName(grantee) === PUBLIC_ROLE)) return;
    const schemas = listDefaultSchemas(options);
    const isGrant = action.is_grant === true;
    if (schemas.length === 0) state.publicCallDefaults.global = isGrant;
    for (const schema of schemas) {
        if (isGrant) state.publicCallDefaults.schemas.add(schema);
        else state.publicCallDefaults.schemas.delete(schema);
    }
};

/**
Apply a DROP FUNCTION, DROP PROCEDURE, or DROP ROUTINE.
*/
export function applyDropFunction(statement: SqlStatement<'DropStmt'>, state: SchemaState): void {
    for (const routine of listNodeFields(statement.fields.objects, 'ObjectWithArgs')) {
        const keys = new Set(listFunctionKeys(state, routine));
        dropFunctions(state, (target) => keys.has(buildFunctionKey(target)));
    }
}

export function dropFunctions(state: SchemaState, isDropped: (target: DatabaseFunction) => boolean): void {
    for (const [key, target] of state.functions) if (isDropped(target)) state.functions.delete(key);
}
