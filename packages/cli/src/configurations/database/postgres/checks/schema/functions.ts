import type { SqlStatement } from '#cli/types/parsers/sql.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { qualifyNameList } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type { Node, DefElem, RoleSpec, TypeName, GrantStmt, VariableSetStmt } from '@pgsql/types';
import { getCreatedAccess, setDefaultAccess } from '#cli/configurations/database/postgres/checks/schema/roles.ts';

import {
    findRoutineKey,
    listArgumentTypes,
    matchesRoutineKind,
} from '#cli/configurations/database/postgres/checks/schema/routines.ts';
import type {
    Migration,
    SchemaState,
    DatabaseFunction,
    StatementApplier,
    MigrationStatement,
} from '#cli/types/configurations/postgres/schema.ts';
import {
    PUBLIC_ROLE,
    KEYWORD_ROLES,
    CALL_PRIVILEGE,
    FUNCTION_KINDS,
    BUILT_IN_SCHEMA,
    SEARCH_PATH_SETTING,
    TRIGGER_RETURN_TYPES,
} from '#cli/config/configurations/postgres/schema.ts';

/**
Build the key of a function and the base that the replay starts it from. Overloads share a name, so the key adds the
argument types to the name.
*/
function buildFunctionEntry(
    names: Node[] | undefined,
    types: Array<TypeName | undefined>,
    source: MigrationStatement,
): [string, DatabaseFunction] {
    const name = qualifyNameList(names);
    const argumentTypes = listArgumentTypes(types);
    return [
        `${name}(${argumentTypes.join(',')})`,
        {
            ...source,
            schema: name.slice(0, name.indexOf('.')),
            name,
            argumentTypes,
            definer: false,
            settings: new Map(),
            volatility: undefined,
            strict: false,
            trigger: false,
            procedure:
                source.statement.kind === 'CreateFunctionStmt'
                    ? source.statement.fields.is_procedure === true
                    : source.statement.kind === 'AlterFunctionStmt' &&
                      source.statement.fields.objtype === 'OBJECT_PROCEDURE',

            definition: undefined,
            callableByPublic: false,
            creator: undefined,
            uncertainAccess: false,
            grants: [],
        },
    ];
}

function listInputTypes(statement: SqlStatement<'CreateFunctionStmt'>): Array<TypeName | undefined> {
    return listNodeFields(statement.fields.parameters, 'FunctionParameter')
        .filter(({ mode }) => mode !== 'FUNC_PARAM_OUT' && mode !== 'FUNC_PARAM_TABLE')
        .map(({ argType }) => argType);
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
function setFunctionContext(routine: DatabaseFunction, action: DefElem): boolean {
    if (action.defname === 'security') {
        routine.definer = action.arg !== undefined && 'Boolean' in action.arg && action.arg.Boolean.boolval === true;
        return true;
    }
    if (action.defname !== 'set' || action.arg === undefined || !('VariableSetStmt' in action.arg)) return false;
    const setting = action.arg.VariableSetStmt;
    setFunctionSetting(routine.settings, setting);
    return setting.kind === 'VAR_RESET_ALL' || setting.name === SEARCH_PATH_SETTING;
}

function setFunctionCalls(routine: DatabaseFunction, action: DefElem): void {
    if (action.defname === 'volatility')
        routine.volatility = action.arg !== undefined && 'String' in action.arg ? action.arg.String.sval : undefined;
    else if (action.defname === 'strict')
        routine.strict = action.arg !== undefined && 'Boolean' in action.arg && action.arg.Boolean.boolval === true;
}

function listGrantedFunctions(grant: GrantStmt, state: SchemaState, at: MigrationStatement): DatabaseFunction[] {
    const defined = state.functions.values().toArray();
    if (grant.targtype === 'ACL_TARGET_ALL_IN_SCHEMA') {
        const schemas = new Set(listNodeFields(grant.objects, 'String').map(({ sval = '' }) => sval));
        return defined.filter((routine) => schemas.has(routine.schema) && matchesRoutineKind(routine, grant.objtype));
    }
    return listNodeFields(grant.objects, 'ObjectWithArgs').flatMap((granted) => {
        const key = findRoutineKey(state, granted, grant.objtype, at);
        return key === undefined ? [] : (state.functions.get(key) ?? []);
    });
}

function applyGrantee(
    routine: DatabaseFunction,
    grantee: RoleSpec,
    { isGrant, ...location }: { isGrant: boolean; migration: Migration; statement: SqlStatement },
): void {
    const role = grantee.rolename ?? KEYWORD_ROLES[grantee.roletype ?? ''] ?? '';
    if (role === PUBLIC_ROLE) {
        routine.uncertainAccess = false;
        routine.callableByPublic = isGrant;
        return;
    }
    routine.grants = routine.grants.filter((granted) => granted.role !== role);
    if (isGrant) routine.grants.push({ role, ...location });
}

function returnsTrigger(type: TypeName | undefined): boolean {
    const path = listNodeFields(type?.names, 'String').map(({ sval = '' }) => sval);
    const name = path.pop() ?? '';
    if (path.length > 1 || (path.length === 1 && path[0] !== BUILT_IN_SCHEMA)) return false;
    return TRIGGER_RETURN_TYPES.has(name);
}

/**
Tell whether a GRANT or a REVOKE changes who may call functions. A REVOKE GRANT OPTION FOR leaves the privilege itself.
*/
export function isCallGrant(grant: GrantStmt): boolean {
    if (!FUNCTION_KINDS.has(grant.objtype ?? '') || (grant.is_grant !== true && grant.grant_option === true))
        return false;
    const privileges = listNodeFields(grant.privileges, 'AccessPriv');
    return grant.privileges === undefined || privileges.some(({ priv_name: name }) => name === CALL_PRIVILEGE);
}

// Replacing an absent function creates it.
export const applyCreateFunction: StatementApplier<'CreateFunctionStmt'> = (statement, state, migration) => {
    const [key, base] = buildFunctionEntry(statement.fields.funcname, listInputTypes(statement), {
        migration,
        statement,
    });
    if (statement.fields.replace === true && state.functions.get(key)?.definition === undefined)
        state.newReplacements.push({ migration, statement });
    const created: DatabaseFunction = {
        ...base,
        ...getCreatedAccess(state, key, base.schema),
        trigger: returnsTrigger(statement.fields.returnType),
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
    const { func, objtype } = statement.fields;
    if (func === undefined) return;
    const key = findRoutineKey(state, func, objtype, { statement, migration });
    if (key === undefined) return;
    const [, base] = buildFunctionEntry(func.objname, listNodeFields(func.objargs, 'TypeName'), {
        migration,
        statement,
    });
    const altered = state.functions.get(key) ?? base;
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
    const routines = listGrantedFunctions(grant, state, { migration, statement });
    for (const routine of routines)
        for (const grantee of grantees)
            applyGrantee(routine, grantee, { isGrant: grant.is_grant === true, migration, statement });
};

export const applyDefaultFunctionPrivileges: StatementApplier<'AlterDefaultPrivilegesStmt'> = (statement, state) => {
    const { action } = statement.fields;
    if (action === undefined || !isCallGrant(action)) return;
    if (
        !listNodeFields(action.grantees, 'RoleSpec').some(
            (grantee) => (grantee.rolename ?? KEYWORD_ROLES[grantee.roletype ?? ''] ?? '') === PUBLIC_ROLE,
        )
    )
        return;
    setDefaultAccess(state, statement.fields);
};
