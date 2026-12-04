import type { Node } from '@pgsql/types';
import type { Session } from '#cli/types/tools.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import type { SqlNodeFields } from '#cli/types/parsers.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { BUCKETS_TABLE } from '#cli/config/configurations/shared.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { findNodeFields, listNodeFields } from '#cli/parsers/code/sql.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { STORAGE_POLICY_EXPLANATIONS } from '#cli/configurations/platform/supabase/explanations.ts';
import { readSupabaseProjectFile } from '#cli/configurations/platform/supabase/checks/project-file.ts';

import {
    splitName,
    getColumnName,
    qualifyNameList,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import {
    BUCKET_COLUMN,
    STORAGE_POLICY_TABLE,
    SUPABASE_CHECK_RULES,
    SUPABASE_PROJECT_FILE,
} from '#cli/config/configurations/supabase.ts';

function isBucketColumn(node: Node | undefined): boolean {
    return getColumnName(node) === BUCKET_COLUMN;
}

function listEqualityBuckets(expression: SqlNodeFields['A_Expr']): string[] {
    for (const [column, value] of [
        [expression.lexpr, expression.rexpr],
        [expression.rexpr, expression.lexpr],
    ]) {
        if (!isBucketColumn(column)) continue;
        const name = findNodeFields(value, 'A_Const')?.sval?.sval;
        if (name !== undefined) return [name];
    }
    return [];
}

function listMembershipBuckets(expression: SqlNodeFields['A_Expr']): string[] {
    if (!isBucketColumn(expression.lexpr)) return [];
    let values: Node[] | undefined;
    if (expression.kind === 'AEXPR_IN') values = findNodeFields(expression.rexpr, 'List')?.items;
    else if (expression.kind === 'AEXPR_OP_ANY') values = findNodeFields(expression.rexpr, 'A_ArrayExpr')?.elements;
    return listNodeFields(values, 'A_Const').flatMap((literal) => literal.sval?.sval ?? []);
}

function listBucketConditions(node: Node | undefined): string[] {
    const boolean = findNodeFields(node, 'BoolExpr');
    if (boolean !== undefined) {
        return boolean.boolop === 'NOT_EXPR'
            ? []
            : (boolean.args ?? []).flatMap((child) => listBucketConditions(child));
    }
    const expression = findNodeFields(node, 'A_Expr');
    if (expression === undefined || splitName(qualifyNameList(expression.name))[1] !== '=') return [];
    return expression.kind === 'AEXPR_OP' ? listEqualityBuckets(expression) : listMembershipBuckets(expression);
}

async function checkStoragePolicies(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const parsed = readSupabaseProjectFile(session, planned);
    if (parsed === undefined) return [];
    if ('error' in parsed) return [parsed.error];
    const place = { file: joinScope(planned.scope.path, SUPABASE_PROJECT_FILE), line: 1 };
    const migrations = await readParsedMigrations(session, planned);
    const policies = buildDatabaseSchema(migrations).policies.get(STORAGE_POLICY_TABLE)?.values() ?? [];
    const policed = new Set(
        [...policies].flatMap((policy) =>
            [policy.qual, policy.with_check].flatMap((node) => listBucketConditions(node)),
        ),
    );
    return (parsed.value.storage?.buckets === undefined ? [] : Object.keys(parsed.value.storage.buckets))
        .filter((bucket) => !policed.has(bucket))
        .map((bucket) => {
            const fingerprint = `${BUCKETS_TABLE}.${bucket}`;
            return {
                ...place,
                rule: SUPABASE_CHECK_RULES.bucketPolicy,
                fingerprint,
                message: `${fingerprint} has no policy on ${STORAGE_POLICY_TABLE} in any migration.`,
            };
        });
}

export const SUPABASE_STORAGE_POLICIES_CHECKS: Readonly<Record<string, CheckCode>> = {
    'supabase/storage-policies': {
        check: checkStoragePolicies,
        explanations: STORAGE_POLICY_EXPLANATIONS,
        fingerprints: true,
    },
};
