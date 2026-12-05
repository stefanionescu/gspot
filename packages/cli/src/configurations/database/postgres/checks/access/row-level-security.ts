import { isTable } from '#cli/system/tables.ts';
import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import type { SqlNodeFields } from '#cli/types/parsers.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import type { DatabasePolicy } from '#cli/types/configurations/postgres.ts';
import { ROW_SECURITY_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { splitName, qualifyNameList } from '#cli/configurations/database/postgres/checks/schema/names.ts';

import {
    readParsedMigrations,
    buildStatementFinding,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    SQL_COMMENT,
    POLICY_RULES,
    ROW_SECURITY_RULE,
    IDENTITY_FUNCTIONS,
    OPEN_POLICY_MESSAGE,
    POLICY_ROLES_MESSAGE,
    IDENTITY_CALL_MESSAGE,
    SECURITY_INVOKER_MESSAGE,
} from '#cli/config/configurations/postgres/access.ts';

function listIdentityCalls(node: unknown): string[] {
    if (Array.isArray(node)) return node.flatMap((child) => listIdentityCalls(child));
    if (!isTable(node) || 'SubLink' in node) return [];
    const call = node['FuncCall'] as SqlNodeFields['FuncCall'] | undefined;
    const name = qualifyNameList(call?.funcname);
    return [
        ...(IDENTITY_FUNCTIONS.has(name) ? [name] : []),
        ...Object.values(node).flatMap((child) => listIdentityCalls(child)),
    ];
}

function isUnexplainedOpenPolicy({ qual, sources }: DatabasePolicy): boolean {
    if (findNodeFields(qual, 'A_Const')?.boolval?.boolval !== true) return false;
    const { migration, statement } = sources.qual;
    const { text } = migration;
    const lineStart = text.lastIndexOf('\n', text.lastIndexOf('\n', statement.start - 1) - 1) + 1;
    const lineEnd = text.indexOf('\n', text.indexOf(';', statement.start));
    return !SQL_COMMENT.test(text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd));
}

/**
Report a policy as the migrations leave it, so that an ALTER POLICY in a new migration fixes a policy that a migration
already made. Each rule reports at the statement that last set the part it reads.
*/
function listPolicyFindings(policy: DatabasePolicy): CheckFinding[] {
    const [role] = listNodeFields(policy.roles, 'RoleSpec');
    const identityCalls = [
        ...listIdentityCalls(policy.qual).map(() => policy.sources.qual),
        ...listIdentityCalls(policy.with_check).map(() => policy.sources.with_check),
    ];
    const { roles: rolesSource, qual: qualSource } = policy.sources;
    return [
        ...(role?.location === -1
            ? [
                  buildStatementFinding(
                      rolesSource.migration,
                      rolesSource.statement,
                      POLICY_RULES.roles,
                      POLICY_ROLES_MESSAGE,
                  ),
              ]
            : []),
        ...identityCalls.map(({ migration, statement }) =>
            buildStatementFinding(migration, statement, POLICY_RULES.identityCall, IDENTITY_CALL_MESSAGE),
        ),
        ...(isUnexplainedOpenPolicy(policy)
            ? [
                  buildStatementFinding(
                      qualSource.migration,
                      qualSource.statement,
                      POLICY_RULES.open,
                      OPEN_POLICY_MESSAGE,
                  ),
              ]
            : []),
    ];
}

async function checkRowLevelSecurity(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = await readParsedMigrations(session, planned);
    const schema = buildDatabaseSchema(migrations);
    const schemas = new Set(getTable(planned.scope.settings, 'postgres').client_schemas);
    return [
        ...schema.tables
            .entries()
            .filter(([table]) => schemas.has(splitName(table)[0]) && !schema.secured.has(table))
            .map(([table, { migration, statement }]) =>
                buildStatementFinding(
                    migration,
                    statement,
                    ROW_SECURITY_RULE,
                    `${table} does not have row level security enabled.`,
                ),
            ),
        ...schema.unprotectedViews
            .entries()
            .filter(([view]) => schemas.has(splitName(view)[0]))
            .map(([, { migration, statement }]) =>
                buildStatementFinding(migration, statement, POLICY_RULES.view, SECURITY_INVOKER_MESSAGE),
            ),
        ...schema.policies
            .values()
            .flatMap((policies) => policies.values())
            .flatMap((policy) => listPolicyFindings(policy)),
    ];
}

export const ROW_LEVEL_SECURITY_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/row-level-security': { check: checkRowLevelSecurity, explanations: ROW_SECURITY_EXPLANATIONS },
};
