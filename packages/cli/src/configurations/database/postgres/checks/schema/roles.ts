import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { Node, RoleSpec, VariableSetStmt, AlterDefaultPrivilegesStmt } from '@pgsql/types';
import { TRANSACTION_ENDS, TRANSACTION_STARTS } from '#cli/config/configurations/postgres/schema.ts';

import type {
    SchemaState,
    DatabaseRole,
    DatabaseFunction,
    StatementApplier,
} from '#cli/types/configurations/postgres/schema.ts';

export function getAssignedRole({ name, kind, args }: VariableSetStmt, session: string | undefined): DatabaseRole {
    const [argument] = listNodeFields(args, 'A_Const');
    const value = kind === 'VAR_SET_VALUE' ? argument?.sval?.sval : undefined;
    if (name === 'session_authorization') return { session: value, current: value };
    const role = value === 'none' ? undefined : value;
    return { session, current: role ?? session };
}

export function listDefaultTargets(options: Node[] | undefined, name: string): Node[] | undefined {
    const option = listNodeFields(options, 'DefElem').find(({ defname }) => defname === name);
    return option?.arg !== undefined && 'List' in option.arg ? option.arg.List.items : undefined;
}

export function getRole(state: Pick<SchemaState, 'role'>, role: RoleSpec): string | undefined {
    if (role.roletype === 'ROLESPEC_SESSION_USER') return state.role.session;
    if (role.roletype === 'ROLESPEC_CURRENT_ROLE' || role.roletype === 'ROLESPEC_CURRENT_USER')
        return state.role.current;
    return role.rolename;
}

export const applyRole: StatementApplier<'VariableSetStmt'> = ({ fields }, state) => {
    if (fields.name !== 'role' && fields.name !== 'session_authorization') return;
    if (fields.is_local === true && state.sessionRole === undefined) return;
    state.role = getAssignedRole(fields, state.role.session);
    if (fields.is_local !== true && state.sessionRole !== undefined) state.sessionRole = state.role;
};

// SET LOCAL lasts through the transaction. AND CHAIN starts the next transaction with the session role.
export const applyRoleTransaction: StatementApplier<'TransactionStmt'> = ({ fields }, state) => {
    const { kind, chain } = fields;
    if (TRANSACTION_STARTS.has(kind)) state.sessionRole ??= state.role;
    if (!TRANSACTION_ENDS.has(kind)) return;
    state.role = state.sessionRole ?? state.role;
    state.sessionRole = chain === true ? state.role : undefined;
};

/**
A schema grant can add to the global grant of its creator. A schema revoke removes only that addition.
*/
export function setDefaultAccess(state: SchemaState, { options, action }: AlterDefaultPrivilegesStmt): void {
    const isGrant = action?.is_grant === true;
    const schemas = listNodeFields(listDefaultTargets(options, 'schemas'), 'String').map(({ sval = '' }) => sval);
    const roles = listNodeFields(listDefaultTargets(options, 'roles'), 'RoleSpec');
    const creators = roles.length === 0 ? [state.role.current] : roles.map((role) => getRole(state, role));
    for (const creator of creators) {
        const defaults = state.publicCallDefaults.get(creator) ?? { global: true, schemas: new Set<string>() };
        state.publicCallDefaults.set(creator, defaults);
        if (schemas.length === 0) defaults.global = isGrant;
        for (const schema of schemas) {
            if (isGrant) defaults.schemas.add(schema);
            else defaults.schemas.delete(schema);
        }
    }
}

/**
CREATE OR REPLACE keeps the original owner and all explicit privileges. A named role's default
revoke cannot establish that PUBLIC lost access to a routine whose creator is unknown.
*/
export function getCreatedAccess(
    state: SchemaState,
    key: string,
    schema: string,
): Pick<DatabaseFunction, 'creator' | 'callableByPublic' | 'grants' | 'uncertainAccess'> {
    const replaced = state.functions.get(key);
    if (replaced !== undefined) {
        const { creator, callableByPublic, grants, uncertainAccess } = replaced;
        return { creator, callableByPublic, grants, uncertainAccess };
    }
    const creator = state.role.current;
    const defaults = state.publicCallDefaults.get(creator);
    const isCallableByPublic = defaults === undefined || defaults.global || defaults.schemas.has(schema);
    const isUncertainAccess =
        creator === undefined &&
        defaults === undefined &&
        state.publicCallDefaults.values().some(({ global, schemas }) => !global && !schemas.has(schema));
    return { creator, callableByPublic: isCallableByPublic, grants: [], uncertainAccess: isUncertainAccess };
}
