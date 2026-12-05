import type { Node } from '@pgsql/types';
import { listNodeFields } from '#cli/parsers/code/sql.ts';
import { qualifyNameList, qualifyRelation } from '#cli/configurations/database/postgres/checks/schema/names.ts';

import type {
    SchemaState,
    DatabasePolicy,
    StatementApplier,
    MigrationStatement,
} from '#cli/types/configurations/postgres.ts';

function setPolicyClause<Clause extends keyof DatabasePolicy['sources']>(
    policy: DatabasePolicy,
    clause: Clause,
    value: DatabasePolicy[Clause],
    source: MigrationStatement,
): void {
    if (value === undefined) return;
    policy[clause] = value;
    policy.sources[clause] = source;
}

// A DROP POLICY names the table, then the policy.
export function dropPolicy(state: SchemaState, _name: string, names: Node[] | undefined): void {
    const [policy] = listNodeFields(names?.slice(-1), 'String');
    state.policies.get(qualifyNameList(names?.slice(0, -1)))?.delete(policy?.sval ?? '');
}

export const applyCreatePolicy: StatementApplier<'CreatePolicyStmt'> = (statement, state, migration) => {
    const { fields } = statement;
    const table = qualifyRelation(fields.table);
    const policies = state.policies.get(table) ?? new Map<string, DatabasePolicy>();
    const source = { migration, statement };
    policies.set(fields.policy_name ?? '', { ...fields, sources: { roles: source, qual: source, with_check: source } });
    state.policies.set(table, policies);
};

/**
Change the clauses of a policy that an ALTER POLICY names. Each clause keeps the statement that set it.
*/
export const applyAlterPolicy: StatementApplier<'AlterPolicyStmt'> = (statement, state, migration) => {
    const { fields } = statement;
    const policy = state.policies.get(qualifyRelation(fields.table))?.get(fields.policy_name ?? '');
    if (policy === undefined) return;
    const source = { migration, statement };
    setPolicyClause(policy, 'roles', fields.roles, source);
    setPolicyClause(policy, 'qual', fields.qual, source);
    setPolicyClause(policy, 'with_check', fields.with_check, source);
};
