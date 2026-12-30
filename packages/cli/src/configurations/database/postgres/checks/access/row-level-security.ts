import { getTable } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import type { RunCache } from '#cli/types/system.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { SqlNodeFields } from '#cli/types/parsers/sql.ts';
import type { PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { COMMENT_TOKENS } from '#cli/config/configurations/postgres/layout.ts';
import { listNodeFields, listTextOffsets } from '#cli/parsers/code/sql/statements.ts';
import { findLineEnd, maskSqlTokens, listSqlTokens } from '#cli/parsers/code/sql/tokens.ts';
import { qualifyNameList } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { hasCommentAbove } from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';
import type { MigrationCheck, DatabasePolicy, MigrationStatement } from '#cli/types/configurations/postgres/schema.ts';

import {
    POLICY_RULES,
    POLICY_CLAUSE,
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

function findUnexplainedClause(
    { migration, statement }: MigrationStatement,
    location: number | undefined,
    cache: RunCache,
): number | undefined {
    const { text, source } = migration;
    const [at] = listTextOffsets(source, [location]);
    const end = findLineEnd(text, statement.end, '\n');
    const sql = text.slice(statement.start, end);
    const tokens = listSqlTokens(sql).toArray();
    const masked = maskSqlTokens(sql, ' ', tokens);
    const clauses = masked
        .matchAll(POLICY_CLAUSE)
        .map(({ index }) => index)
        .toArray();
    const literal = (at ?? statement.start) - statement.start;
    const start = clauses.findLast((offset) => offset <= literal) ?? literal;
    const next = clauses.find((offset) => offset > literal) ?? sql.length;
    const after = Math.min(next, findLineEnd(sql, literal, '\n'));
    const isComment = tokens.some(
        (token) => COMMENT_TOKENS.has(token.kind) && token.start >= start && token.start < after,
    );
    const position = statement.start + start;
    const isAbove =
        hasCommentAbove(text, position, cache) ||
        (clauses.length === 1 && hasCommentAbove(text, statement.start, cache));
    return isComment || isAbove ? undefined : position;
}

/**
PostgreSQL stores a WITH CHECK inherited from USING only once. Inspect explicit clauses separately
and keep the source of each one when a later ALTER POLICY changes just the other.
*/
function listOpenClauses(policy: DatabasePolicy, cache: RunCache): CheckFinding[] {
    const findings: CheckFinding[] = [];
    for (const clause of ['qual', 'with_check'] as const) {
        const value = policy[clause];
        if (value === undefined || !('A_Const' in value) || value.A_Const.boolval?.boolval !== true) continue;
        const source = policy.sources[clause];
        const position = findUnexplainedClause(source, value.A_Const.location, cache);
        if (position === undefined) continue;
        const { migration } = source;
        findings.push({
            file: migration.path,
            ...getPosition(migration.text, position),
            rule: POLICY_RULES.open,
            message: OPEN_POLICY_MESSAGE[clause],
        });
    }
    return findings;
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
    const { roles: rolesSource } = policy.sources;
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
        ...listOpenClauses(policy, cache),
    ];
}

async function checkRowLevelSecurity(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = await readParsedMigrations(session, planned);
    const schema = buildDatabaseSchema(migrations, session.cache);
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

export const ROW_LEVEL_SECURITY_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/row-level-security': { check: checkRowLevelSecurity, explanations: ROW_SECURITY_EXPLANATIONS },
};
