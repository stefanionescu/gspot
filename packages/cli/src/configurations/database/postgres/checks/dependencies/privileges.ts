import { findValueAt } from '#cli/system/tables.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { PUBLIC_ROLE, FUNCTION_KINDS } from '#cli/config/configurations/postgres/schema.ts';
import { isCallGrant } from '#cli/configurations/database/postgres/checks/schema/functions.ts';
import type { RoleSpec, GrantStmt, GrantRoleStmt, AlterDefaultPrivilegesStmt } from '@pgsql/types';
import { getRole, listDefaultTargets } from '#cli/configurations/database/postgres/checks/schema/roles.ts';
import { getNodeTarget, findNameOrigin } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { buildLookup, checkLookup } from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
import { replaceDeclaration } from '#cli/configurations/database/postgres/checks/dependencies/transactions.ts';

import type {
    SqlTarget,
    QueryContext,
    DependencyStep,
    SqlDeclaration,
    DependencyState,
} from '#cli/types/configurations/postgres/dependencies.ts';

function hasUsageGrant(grant: GrantStmt): boolean {
    const privileges = listNodeFields(grant.privileges, 'AccessPriv');
    if (grant.grant_option === true && grant.is_grant !== true) return false;
    return (
        grant.objtype === 'OBJECT_SCHEMA' &&
        (grant.privileges === undefined || privileges.some(({ priv_name: name }) => name === 'usage'))
    );
}

function listSchemaRoutines(state: DependencyState, grant: GrantStmt): SqlDeclaration[] {
    if (!FUNCTION_KINDS.has(grant.objtype ?? '')) return [];
    const schemas = new Set(listNodeFields(grant.objects, 'String').map(({ sval }) => sval));
    return state.declarations
        .values()
        .flatMap((values) => values)
        .filter((declaration) => {
            if (!schemas.has(declaration.schema)) return false;
            if (declaration.kind === 'function') return grant.objtype !== 'OBJECT_PROCEDURE';
            return declaration.kind === 'procedure' && grant.objtype !== 'OBJECT_FUNCTION';
        })
        .toArray();
}

function findGrantTarget(context: QueryContext, step: DependencyStep, target: SqlTarget): SqlDeclaration | undefined {
    const origin = findNameOrigin(step, target.name);
    const lookup = buildLookup(target, origin, context.search);
    const match = checkLookup(context, lookup);
    if (match.status !== 'found' || match.declaration !== undefined || target.kind !== 'schema')
        return match.declaration;
    return {
        name: target.name,
        id: context.trace.nextId++,
        kind: 'schema',
        schema: '',
        parameters: [],
        origin,
        access: new Map(),
        fields: undefined,
    };
}

function listGrantTargets(context: QueryContext, step: DependencyStep, grant: GrantStmt): SqlDeclaration[] {
    if (grant.targtype === 'ACL_TARGET_ALL_IN_SCHEMA') return listSchemaRoutines(context.trace.state, grant);
    const declarations: SqlDeclaration[] = [];
    for (const node of grant.objects ?? []) {
        const target = getNodeTarget(node, grant.objtype);
        if (target === undefined) continue;
        const match = findGrantTarget(context, step, target);
        if (match !== undefined) declarations.push(match);
    }
    return declarations;
}

function changeInheritance(state: DependencyState, role: string | undefined, options: GrantStmt['objects']): void {
    if (role === undefined) return;
    const setting = listNodeFields(options, 'DefElem').find((option) => option.defname === 'inherit');
    if (setting === undefined) return;
    if (findValueAt(setting, ['arg', 'Boolean', 'boolval']) === true) state.noInherit.delete(role);
    else state.noInherit.add(role);
}

function getGrantee(state: DependencyState, role: RoleSpec): string | undefined {
    if (role.roletype === 'ROLESPEC_PUBLIC') return PUBLIC_ROLE;
    return getRole(state, role);
}

/**
Default privileges apply at creation. An explicit grant changes only the declarations
that exist now, including a grant on every routine of a schema.
*/
export function applyAccessChange(context: QueryContext, step: DependencyStep): void {
    const { statement, origin } = step;
    const { state } = context.trace;
    if (statement.kind === 'CreateRoleStmt') changeInheritance(state, statement.fields.role, statement.fields.options);
    if (statement.kind === 'AlterRoleStmt')
        changeInheritance(state, statement.fields.role?.rolename, statement.fields.options);
    if (statement.kind === 'GrantRoleStmt') changeMembership(state, statement.fields);
    if (
        statement.kind === 'AlterDefaultPrivilegesStmt' &&
        statement.fields.action !== undefined &&
        isCallGrant(statement.fields.action)
    ) {
        changeDefaultAccess(state, statement.fields);
    }
    if (statement.kind === 'AlterOwnerStmt' && statement.fields.object !== undefined) {
        const target = getNodeTarget(statement.fields.object, statement.fields.objectType);
        if (target === undefined) return;
        const declaration = findGrantTarget(context, step, target);
        if (declaration !== undefined)
            replaceDeclaration(state, { ...declaration, creator: statement.fields.newowner?.rolename });
    }
    if (statement.kind !== 'GrantStmt') return;
    const grant = statement.fields;
    const targets = listGrantTargets(context, step, grant);
    if (!isCallGrant(grant) && !hasUsageGrant(grant)) return;
    const roles = listGrantees(state, grant);
    for (const declaration of targets) {
        const access = new Map(declaration.access);
        for (const role of roles) access.set(role, grant.is_grant === true);
        replaceDeclaration(state, { ...declaration, access, accessSite: origin });
    }
}

export function getRoutineAccess(state: DependencyState, schema: string): Map<string, boolean> {
    const creator = state.role.current;
    const access = new Map(state.defaults.get(JSON.stringify([creator, ''])));
    if (!access.has(PUBLIC_ROLE)) access.set(PUBLIC_ROLE, true);
    const local = state.defaults.get(JSON.stringify([creator, schema]));
    for (const [role, granted] of local ?? []) if (granted) access.set(role, true);
    return access;
}

export function changeDefaultAccess(state: DependencyState, { action, options }: AlterDefaultPrivilegesStmt): void {
    if (action === undefined) return;
    const targets = listNodeFields(listDefaultTargets(options, 'roles'), 'RoleSpec');
    const creators = targets.length === 0 ? [state.role.current] : targets.map((role) => getRole(state, role));
    const schemas = listNodeFields(listDefaultTargets(options, 'schemas'), 'String').map(({ sval = '' }) => sval);
    const grantees = listNodeFields(action.grantees, 'RoleSpec');
    for (const creator of creators) {
        for (const schema of schemas.length === 0 ? [''] : schemas) {
            const key = JSON.stringify([creator, schema]);
            const access = new Map(state.defaults.get(key));
            for (const role of grantees) access.set(getGrantee(state, role) ?? '', action.is_grant === true);
            state.defaults.set(key, access);
        }
    }
}

export function changeMembership(state: DependencyState, grant: GrantRoleStmt): void {
    const roles = listNodeFields(grant.granted_roles, 'AccessPriv').map(({ priv_name = '' }) => priv_name);
    for (const grantee of listNodeFields(grant.grantee_roles, 'RoleSpec')) {
        const member = getGrantee(state, grantee) ?? '';
        const parents = new Set(state.roles.get(member));
        for (const role of roles) {
            if (grant.is_grant === true) parents.add(role);
            else parents.delete(role);
        }
        state.roles.set(member, parents);
    }
}

// A grant to a role without a proven membership path does not grant the hook role access.
export function hasDatabaseAccess(
    state: DependencyState,
    declaration: SqlDeclaration,
    role: string,
): boolean | undefined {
    const seen = new Set<string>([role, PUBLIC_ROLE]);
    const grants = declaration.access;
    let isUncertain = grants.get('') === true;
    for (const name of seen) {
        if (grants.get(name) === true || declaration.creator === name) return true;
        if (state.noInherit.has(name)) continue;
        for (const group of state.roles.get(name) ?? []) {
            if (group === '') isUncertain = true;
            else seen.add(group);
        }
    }
    if (declaration.creator === undefined && grants.get(PUBLIC_ROLE) !== true) {
        for (const defaults of state.defaults.values()) if (defaults.get(role) === true) isUncertain = true;
    }
    return isUncertain ? undefined : false;
}

export function listGrantees(state: DependencyState, grant: GrantStmt): string[] {
    const grantees = listNodeFields(grant.grantees, 'RoleSpec');
    return grantees.map((role) => getGrantee(state, role) ?? '');
}
