import { posix } from 'node:path';
import type { Node } from '@pgsql/types';
import type { Session } from '#cli/types/tools.ts';
import type { SqlNodeFields } from '#cli/types/parsers/sql.ts';
import { BUCKETS_TABLE } from '#cli/config/configurations/shared.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import type { PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import type { MigrationCheck } from '#cli/types/configurations/postgres/schema.ts';
import { qualifyNameList } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { readSupabaseProjectFile } from '#cli/configurations/platform/supabase/checks/project-file.ts';

import {
    BUCKET_COLUMN,
    BUCKET_FINGERPRINT,
    STORAGE_POLICY_TABLE,
    SUPABASE_CHECK_RULES,
    SUPABASE_PROJECT_FILE,
    STORAGE_POLICY_EXPLANATIONS,
} from '#cli/config/configurations/supabase.ts';

/**
Find the bucket that `column = value` compares the bucket column with. A column reference ends with the column, after
any table, schema, and database that it names.
*/
function findComparedBucket(column: Node | undefined, value: Node | undefined): string | undefined {
    if (column === undefined || value === undefined || !('ColumnRef' in column) || !('A_Const' in value))
        return undefined;
    const name = listNodeFields(column.ColumnRef.fields, 'String').at(-1)?.sval;
    return name === BUCKET_COLUMN ? value.A_Const.sval?.sval : undefined;
}

function listEqualityBuckets(expression: SqlNodeFields['A_Expr']): string[] {
    for (const [column, value] of [
        [expression.lexpr, expression.rexpr],
        [expression.rexpr, expression.lexpr],
    ]) {
        const name = findComparedBucket(column, value);
        if (name !== undefined) return [name];
    }
    return [];
}

/**
List the values that `IN (...)` or `= ANY (ARRAY[...])` compares with.
*/
function listMemberValues({ kind, rexpr }: SqlNodeFields['A_Expr']): Node[] | undefined {
    if (rexpr === undefined) return undefined;
    if (kind === 'AEXPR_IN' && 'List' in rexpr) return rexpr.List.items;
    return kind === 'AEXPR_OP_ANY' && 'A_ArrayExpr' in rexpr ? rexpr.A_ArrayExpr.elements : undefined;
}

function listMembershipBuckets(expression: SqlNodeFields['A_Expr']): string[] {
    const { lexpr } = expression;
    const column = lexpr !== undefined && 'ColumnRef' in lexpr ? listNodeFields(lexpr.ColumnRef.fields, 'String') : [];
    if (column.at(-1)?.sval !== BUCKET_COLUMN) return [];
    return listNodeFields(listMemberValues(expression), 'A_Const').flatMap((literal) => literal.sval?.sval ?? []);
}

function listBucketConditions(node: Node | undefined): string[] {
    if (node === undefined) return [];
    if ('BoolExpr' in node) {
        const { boolop, args } = node.BoolExpr;
        return boolop === 'NOT_EXPR' ? [] : (args ?? []).flatMap((child) => listBucketConditions(child));
    }
    if (!('A_Expr' in node)) return [];
    const expression = node.A_Expr;
    // The replay keeps no name with a dot in it, so the first dot of the operator name ends its schema.
    const operator = qualifyNameList(expression.name);
    if (operator.slice(operator.indexOf('.') + 1) !== '=') return [];
    return expression.kind === 'AEXPR_OP' ? listEqualityBuckets(expression) : listMembershipBuckets(expression);
}

async function checkStoragePolicies(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const parsed = readSupabaseProjectFile(session, planned);
    if (parsed === undefined) return [];
    if ('error' in parsed) return [parsed.error];
    const place = {
        file: posix.join(planned.scope.path, SUPABASE_PROJECT_FILE),
        line: 1,
    };
    const migrations = await readParsedMigrations(session, planned);
    const policies = buildDatabaseSchema(migrations, session.cache).policies.get(STORAGE_POLICY_TABLE)?.values() ?? [];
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

export const SUPABASE_STORAGE_POLICIES_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'supabase/storage-policies': {
        check: checkStoragePolicies,
        explanations: STORAGE_POLICY_EXPLANATIONS,
        fingerprint: BUCKET_FINGERPRINT,
    },
};
