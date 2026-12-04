import type { SqlNodeFields } from '#cli/types/parsers.ts';
import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { POLICY_CLAUSES, SCHEMA_NAME_INDEX, POLICY_SCHEMA_INDEX } from '#cli/config/configurations/postgres/schema.ts';

import type {
    SchemaState,
    DatabasePolicy,
    StatementApplier,
    MigrationStatement,
} from '#cli/types/configurations/database.ts';

/**
Change the clauses of a policy that an ALTER POLICY names. Each clause keeps the statement that set it.
*/
function alterPolicy(
    policy: DatabasePolicy,
    fields: SqlNodeFields['AlterPolicyStmt'],
    source: MigrationStatement,
): void {
    if (fields.roles !== undefined) policy.roles = fields.roles;
    if (fields.qual !== undefined) policy.qual = fields.qual;
    if (fields.with_check !== undefined) policy.with_check = fields.with_check;
    for (const clause of POLICY_CLAUSES) if (fields[clause] !== undefined) policy.sources[clause] = source;
}

export function dropPolicy(state: SchemaState, _name: string, names: string[]): void {
    state.policies
        .get(qualifyName(names.at(POLICY_SCHEMA_INDEX), names.at(SCHEMA_NAME_INDEX)))
        ?.delete(names.at(-1) ?? '');
}

export function renamePolicy(state: SchemaState, table: string, previous: string, name: string): void {
    const policies = state.policies.get(table);
    const policy = policies?.get(previous);
    if (policy === undefined) return;
    policies?.delete(previous);
    policies?.set(name, policy);
}

export const applyCreatePolicy: StatementApplier<'CreatePolicyStmt'> = (statement, state, migration) => {
    const { fields } = statement;
    const table = qualifyName(fields.table?.schemaname, fields.table?.relname);
    const policies = state.policies.get(table) ?? new Map<string, DatabasePolicy>();
    const source = { migration, statement };
    policies.set(fields.policy_name ?? '', { ...fields, sources: { roles: source, qual: source, with_check: source } });
    state.policies.set(table, policies);
};

export const applyAlterPolicy: StatementApplier<'AlterPolicyStmt'> = (statement, state, migration) => {
    const { fields } = statement;
    const policies = state.policies.get(qualifyName(fields.table?.schemaname, fields.table?.relname));
    const policy = policies?.get(fields.policy_name ?? '');
    if (policy !== undefined) alterPolicy(policy, fields, { migration, statement });
};
