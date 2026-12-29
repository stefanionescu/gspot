import { findValueAt } from '#cli/system/tables.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { PUBLIC_ROLE, FUNCTION_KINDS } from '#cli/config/configurations/postgres/schema.ts';
import { findNameOrigin } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { isCallGrant } from '#cli/configurations/database/postgres/checks/schema/functions.ts';
import type { RoleSpec, GrantStmt, GrantRoleStmt, AlterDefaultPrivilegesStmt } from '@pgsql/types';
import { getRole, listDefaultTargets } from '#cli/configurations/database/postgres/checks/schema/roles.ts';
import { replaceDeclaration } from '#cli/configurations/database/postgres/checks/dependencies/transactions.ts';

import {
    buildLookup,
    checkLookup,
    getNodeTarget,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';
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
    const targets = grant.objects ?? [];
    for (const node of targets) {
        const target = getNodeTarget(context, node, grant.objtype);
        if (target === undefined) continue;
        const match = findGrantTarget(context, step, target);
        if (match !== undefined) declarations.push(match);
    }
    return declarations;
}

function getInheritance(options: GrantStmt['objects']): boolean | undefined {
    const setting = listNodeFields(options, 'DefElem').find((option) => option.defname === 'inherit');
    if (setting === undefined) return undefined;
    return findValueAt(setting, ['arg', 'Boolean', 'boolval']) === true;
}

function changeInheritance(state: DependencyState, role: string | undefined, options: GrantStmt['objects']): void {
    if (role === undefined) return;
    const inherit = getInheritance(options);
    if (inherit === undefined) return;
    if (inherit) state.noInherit.delete(role);
    else state.noInherit.add(role);
}

function changeOwner(context: QueryContext, step: DependencyStep): void {
    const { statement } = step;
    if (statement.kind !== 'AlterOwnerStmt' || statement.fields.object === undefined) return;
    const target = getNodeTarget(context, statement.fields.object, statement.fields.objectType);
    if (target === undefined) return;
    const declaration = findGrantTarget(context, step, target);
    if (declaration === undefined) return;
    replaceDeclaration(context.trace.state, { ...declaration, creator: statement.fields.newowner?.rolename });
}

function applyGrant(context: QueryContext, step: DependencyStep, grant: GrantStmt): void {
    const { state } = context.trace;
    const targets = listGrantTargets(context, step, grant);
    if (!isCallGrant(grant) && !hasUsageGrant(grant)) return;
    const roles = listNodeFields(grant.grantees, 'RoleSpec').map((role) => getGrantee(state, role) ?? '');
    for (const declaration of targets) {
        const access = new Map(declaration.access);
        for (const role of roles) access.set(role, grant.is_grant === true);
        replaceDeclaration(state, { ...declaration, access, accessSite: step.origin });
    }
}

function getGrantee(state: DependencyState, role: RoleSpec): string | undefined {
    if (role.roletype === 'ROLESPEC_PUBLIC') return PUBLIC_ROLE;
    return getRole(state, role);
}

function changeDefaultAccess(state: DependencyState, { action, options }: AlterDefaultPrivilegesStmt): void {
    if (action === undefined || !isCallGrant(action)) return;
    const targets = listNodeFields(listDefaultTargets(options, 'roles'), 'RoleSpec');
    const creators = targets.length === 0 ? [state.role.current] : targets.map((role) => getRole(state, role));
    const schemas = listNodeFields(listDefaultTargets(options, 'schemas'), 'String').map(({ sval = '' }) => sval);
    const grantees = listNodeFields(action.grantees, 'RoleSpec').map((role) => getGrantee(state, role) ?? '');
    if (schemas.length === 0) schemas.push('');
    for (const creator of creators) {
        for (const schema of schemas) {
            const key = JSON.stringify([creator, schema]);
            const access = new Map(state.defaults.get(key));
            for (const role of grantees) access.set(role, action.is_grant === true);
            state.defaults.set(key, access);
        }
    }
}

function canChangeInheritance(grant: GrantRoleStmt): boolean {
    if (grant.is_grant === true) return true;
    if (grant.opt === undefined) return true;
    return getInheritance(grant.opt) !== undefined;
}

function changeMembership(state: DependencyState, grant: GrantRoleStmt): void {
    if (!canChangeInheritance(grant)) return;
    const inherit = getInheritance(grant.opt);
    const roles = listNodeFields(grant.granted_roles, 'AccessPriv').map(({ priv_name = '' }) => priv_name);
    for (const grantee of listNodeFields(grant.grantee_roles, 'RoleSpec')) {
        const member = getGrantee(state, grantee) ?? '';
        const parents = new Set(state.roles.get(member));
        const isInherited = inherit ?? !state.noInherit.has(member);
        for (const role of roles) {
            if (grant.is_grant === true && isInherited) parents.add(role);
            else parents.delete(role);
        }
        state.roles.set(member, parents);
    }
}

function hasGrant(declaration: SqlDeclaration, roles: Set<string>): boolean {
    for (const name of roles) {
        if (name === '') continue;
        if (declaration.access.get(name) ?? declaration.creator === name) return true;
    }
    return false;
}

function listInheritedRoles(state: DependencyState, role: string): Set<string> {
    const queue = [role, PUBLIC_ROLE];
    const seen = new Set<string>();
    while (queue.length > 0) {
        const name = queue.pop();
        if (name === undefined || seen.has(name)) continue;
        seen.add(name);
        const parents = state.roles.get(name);
        if (parents !== undefined) queue.push(...parents);
    }
    return seen;
}

/**
Default privileges apply at creation. An explicit grant changes only the declarations
that exist now, including a grant on every routine of a schema.
*/
export function applyAccessChange(context: QueryContext, step: DependencyStep): void {
    const { statement } = step;
    const { state } = context.trace;
    switch (statement.kind) {
        case 'CreateRoleStmt': {
            changeInheritance(state, statement.fields.role, statement.fields.options);
            break;
        }
        case 'AlterRoleStmt': {
            changeInheritance(state, statement.fields.role?.rolename, statement.fields.options);
            break;
        }
        case 'GrantRoleStmt': {
            changeMembership(state, statement.fields);
            break;
        }
        case 'AlterDefaultPrivilegesStmt': {
            changeDefaultAccess(state, statement.fields);
            break;
        }
        case 'AlterOwnerStmt': {
            changeOwner(context, step);
            break;
        }
        case 'GrantStmt': {
            applyGrant(context, step, statement.fields);
            break;
        }
        default: {
            break;
        }
    }
}

export function getRoutineAccess(state: DependencyState, schema: string): Map<string, boolean> {
    const creator = state.role.current;
    const access = new Map(state.defaults.get(JSON.stringify([creator, ''])));
    if (!access.has(PUBLIC_ROLE)) access.set(PUBLIC_ROLE, true);
    const local = state.defaults.get(JSON.stringify([creator, schema])) ?? [];
    for (const [role, granted] of local) if (granted) access.set(role, true);
    return access;
}

// A grant to a role without a proven membership path does not grant the hook role access.
export function hasDatabaseAccess(
    state: DependencyState,
    declaration: SqlDeclaration,
    role: string,
): boolean | undefined {
    const roles = listInheritedRoles(state, role);
    const { access, creator } = declaration;
    if (hasGrant(declaration, roles)) return true;
    if (roles.has('') || access.get('') === true) return undefined;
    if (creator !== undefined || declaration.kind !== 'function') return false;
    const isUncertain = state.defaults.values().some((defaults) => defaults.get(role) === true);
    return isUncertain ? undefined : false;
}
