import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import type { RunCache } from '#cli/types/system.ts';
import { listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlNodeFields } from '#cli/types/parsers.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { DatabasePolicy } from '#cli/types/configurations/postgres.ts';
import type { CheckCode, PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { qualifyNameList } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { hasCommentAbove, readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';

import {
    SQL_COMMENT,
    POLICY_RULES,
    ROW_SECURITY_RULE,
    IDENTITY_FUNCTIONS,
    OPEN_POLICY_MESSAGE,
    POLICY_ROLES_MESSAGE,
    IDENTITY_CALL_MESSAGE,
    SECURITY_INVOKER_MESSAGE,
    ROW_SECURITY_EXPLANATIONS,
} from '#cli/config/configurations/postgres/access.ts';

function listIdentityCalls(node: unknown): string[] {
    if (Array.isArray(node)) return node.flatMap((child) => listIdentityCalls(child));
    if (typeof node !== 'object' || node === null || 'SubLink' in node) return [];
    const call = ('FuncCall' in node ? node.FuncCall : undefined) as SqlNodeFields['FuncCall'] | undefined;
    const name = qualifyNameList(call?.funcname);
    return [
        ...(IDENTITY_FUNCTIONS.has(name) ? [name] : []),
        ...Object.values(node).flatMap((child) => listIdentityCalls(child)),
    ];
}

function isUnexplainedOpenPolicy({ qual, sources }: DatabasePolicy, cache: RunCache): boolean {
    const constant = qual !== undefined && 'A_Const' in qual ? qual.A_Const : undefined;
    if (constant?.boolval?.boolval !== true) return false;
    const { migration, statement } = sources.qual;
    const { text } = migration;
    const lineStart = text.lastIndexOf('\n', statement.start - 1) + 1;
    const lineEnd = text.indexOf('\n', text.indexOf(';', statement.start));
    return (
        !hasCommentAbove(text, statement.start, cache) &&
        !SQL_COMMENT.test(text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd))
    );
}

/**
Report a policy as the migrations leave it, so that an ALTER POLICY in a new migration fixes a policy that a migration
already made. Each rule reports at the statement that last set the part it reads.
*/
function listPolicyFindings(policy: DatabasePolicy, cache: RunCache): CheckFinding[] {
    const [role] = listNodeFields(policy.roles, 'RoleSpec');
    const identityCalls = [
        ...listIdentityCalls(policy.qual).map(() => policy.sources.qual),
        ...listIdentityCalls(policy.with_check).map(() => policy.sources.with_check),
    ];
    const { roles: rolesSource, qual: qualSource } = policy.sources;
    return [
        ...(role?.location === -1
            ? [
                  {
                      file: rolesSource.migration.path,
                      ...getPosition(rolesSource.migration.text, rolesSource.statement.start),
                      rule: POLICY_RULES.roles,
                      message: POLICY_ROLES_MESSAGE,
                  },
              ]
            : []),
        ...identityCalls.map(({ migration, statement }) => ({
            file: migration.path,
            ...getPosition(migration.text, statement.start),
            rule: POLICY_RULES.identityCall,
            message: IDENTITY_CALL_MESSAGE,
        })),
        ...(isUnexplainedOpenPolicy(policy, cache)
            ? [
                  {
                      file: qualSource.migration.path,
                      ...getPosition(qualSource.migration.text, qualSource.statement.start),
                      rule: POLICY_RULES.open,
                      message: OPEN_POLICY_MESSAGE,
                  },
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
            .filter(([table]) => schemas.has(table.slice(0, table.indexOf('.'))) && !schema.secured.has(table))
            .map(([table, { migration, statement }]) => ({
                file: migration.path,
                ...getPosition(migration.text, statement.start),
                rule: ROW_SECURITY_RULE,
                message: `${table} does not have row level security enabled.`,
            })),
        ...schema.unprotectedViews
            .entries()
            .filter(([view]) => schemas.has(view.slice(0, view.indexOf('.'))))
            .map(([, { migration, statement }]) => ({
                file: migration.path,
                ...getPosition(migration.text, statement.start),
                rule: POLICY_RULES.view,
                message: SECURITY_INVOKER_MESSAGE,
            })),
        ...schema.policies
            .values()
            .flatMap((policies) => policies.values())
            .flatMap((policy) => listPolicyFindings(policy, session.cache)),
    ];
}

export const ROW_LEVEL_SECURITY_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/row-level-security': { check: checkRowLevelSecurity, explanations: ROW_SECURITY_EXPLANATIONS },
};
