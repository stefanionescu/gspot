import type { SqlStatement } from '#cli/types/parsers.ts';
import type { Node, RoleSpec, GrantStmt } from '@pgsql/types';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { SCHEMA_NAME_INDEX, SCHEMA_REVOKE_KINDS } from '#cli/config/configurations/postgres/schema.ts';
import { grantsCall, listFunctionGrantKeys } from '#cli/configurations/database/postgres/checks/schema/functions.ts';

import type {
    SchemaState,
    GrantTargets,
    StatementApplier,
    MigrationStatement,
} from '#cli/types/configurations/database.ts';

/**
Build the key of a type. A GRANT ON TYPE and a GRANT ON DOMAIN reach the same type.
*/
function buildTypeKey(names: Array<string | undefined>): string {
    return `${qualifyName(names.at(SCHEMA_NAME_INDEX), names.at(-1))}${JSON.stringify(['OBJECT_TYPE'])}`;
}

/**
Build the key of an object of a grant that is neither a relation, a function, nor a type. A schema, and the objects of
a schema that a grant on all of them reaches, key as the schema and a dot, then their kind. An object outside a schema,
such as a database, keys as its kind and its node.
*/
function buildNamedKey({ objtype, targtype }: GrantStmt, node: Node): string {
    const kind = JSON.stringify([objtype, targtype]);
    const isInSchema = objtype === 'OBJECT_SCHEMA' || targtype === 'ACL_TARGET_ALL_IN_SCHEMA';
    return isInSchema ? `${findNodeFields(node, 'String')?.sval ?? ''}.${kind}` : `${kind}${JSON.stringify(node)}`;
}

function listGrantKeys(state: SchemaState, grant: GrantStmt, node: Node): string[] {
    const relation = findNodeFields(node, 'RangeVar');
    if (relation !== undefined) return [qualifyName(relation.schemaname, relation.relname)];
    const routine = findNodeFields(node, 'ObjectWithArgs');
    if (routine !== undefined) return listFunctionGrantKeys(state, routine);
    const names = listNodeFields(findNodeFields(node, 'List')?.items, 'String').map(({ sval }) => sval);
    return [names.length > 0 ? buildTypeKey(names) : buildNamedKey(grant, node)];
}

function readRoleName({ rolename, roletype }: RoleSpec): string {
    return rolename ?? roletype ?? '';
}

/**
Read the kind of the object that a GRANT ALL names. A GRANT ON TABLE also reaches a sequence.
*/
function readGrantedKind(state: SchemaState, target: string, { statement }: MigrationStatement): string {
    if (statement.kind !== 'GrantStmt') return '';
    const { objtype = '' } = statement.fields;
    return objtype === 'OBJECT_TABLE' && state.sequences.has(target) ? 'OBJECT_SEQUENCE' : objtype;
}

/**
End the GRANT ALL statements under a schema that a REVOKE on all objects of one kind in the schema reaches.
*/
function revokeAllInSchema(state: SchemaState, grant: GrantStmt, roles: string[]): void {
    const prefixes = listNodeFields(grant.objects, 'String').map(({ sval = '' }) => `${sval}.`);
    const kinds = SCHEMA_REVOKE_KINDS[grant.objtype ?? ''];
    for (const [target, grants] of state.grantAllStatements) {
        if (!prefixes.some((prefix) => target.startsWith(prefix))) continue;
        for (const [role, held] of grants)
            if (roles.includes(role) && kinds?.has(readGrantedKind(state, target, held)) === true) grants.delete(role);
    }
}

/**
End the GRANT ALL statements of the roles that a REVOKE names. A REVOKE ends them when it takes every privilege: ALL,
or EXECUTE on a function, its one privilege. A REVOKE GRANT OPTION FOR leaves each role the privileges it holds.
*/
function applyRevoke(state: SchemaState, { grant, targets }: GrantTargets, roles: string[]): void {
    if (grant.grant_option === true || (grant.privileges !== undefined && !grantsCall(grant))) return;
    for (const target of targets) for (const role of roles) state.grantAllStatements.get(target)?.delete(role);
    if (grant.targtype === 'ACL_TARGET_ALL_IN_SCHEMA') revokeAllInSchema(state, grant, roles);
}

/**
Record a GRANT ALL for each role on each target, or apply a REVOKE. A grant of named privileges records nothing.
*/
function applyToTargets(state: SchemaState, { grant, targets }: GrantTargets, source: MigrationStatement): void {
    const roles = listNodeFields(grant.grantees, 'RoleSpec').map((role) => readRoleName(role));
    if (grant.is_grant !== true) applyRevoke(state, { grant, targets }, roles);
    else if (grant.privileges === undefined)
        for (const target of targets) {
            const granted = roles.map((role) => [role, source] as const);
            state.grantAllStatements.set(
                target,
                new Map([...(state.grantAllStatements.get(target) ?? []), ...granted]),
            );
        }
}

/**
End the GRANT ALL statements on the types that a DROP TYPE or a DROP DOMAIN drops.
*/
export function dropTypeGrants(statement: SqlStatement<'DropStmt'>, state: SchemaState): void {
    for (const type of listNodeFields(statement.fields.objects, 'TypeName'))
        state.grantAllStatements.delete(buildTypeKey(listNodeFields(type.names, 'String').map(({ sval }) => sval)));
}

/**
End the GRANT ALL statements on each schema that a DROP SCHEMA drops, on every object in it, and on its default
privileges, and forget its sequences.
*/
export function dropSchemaGrants(state: SchemaState, prefixes: string[]): void {
    for (const keys of [state.grantAllStatements, state.sequences])
        for (const key of keys.keys()) if (prefixes.some((prefix) => key.startsWith(prefix))) keys.delete(key);
}

/**
Apply a GRANT or a REVOKE to the GRANT ALL statements of its objects.
*/
export const applyGrantAll: StatementApplier<'GrantStmt'> = (statement, state, migration) => {
    const grant = statement.fields;
    const targets = (grant.objects ?? []).flatMap((node) => listGrantKeys(state, grant, node));
    applyToTargets(state, { grant, targets }, { migration, statement });
};

/**
Apply ALTER DEFAULT PRIVILEGES to the GRANT ALL statements of the defaults that it changes. Postgres keeps the defaults
of each role in each schema apart, so a key holds one schema and one role. Without IN SCHEMA, the defaults hold for
every schema. Without FOR ROLE, they belong to the role that runs the migration, which the replay does not know, so the
key holds no role.
*/
export const applyDefaultGrantAll: StatementApplier<'AlterDefaultPrivilegesStmt'> = (statement, state, migration) => {
    const { options, action } = statement.fields;
    if (action === undefined) return;
    const optionValues = new Map(
        listNodeFields(options, 'DefElem').map(({ defname, arg }) => [defname, findNodeFields(arg, 'List')?.items]),
    );
    const schemas = listNodeFields(optionValues.get('schemas'), 'String').map(({ sval = '' }) => `${sval}.`);
    const owners = listNodeFields(optionValues.get('roles'), 'RoleSpec').map((role) => readRoleName(role));
    const targets = (schemas.length === 0 ? [''] : schemas).flatMap((schema) =>
        (owners.length === 0 ? [''] : owners).map(
            (owner) => `${schema}${JSON.stringify([action.objtype, action.targtype, owner])}`,
        ),
    );
    applyToTargets(state, { grant: action, targets }, { migration, statement });
};
