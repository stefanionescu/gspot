import type { Session } from '#cli/types/tools.ts';
import { listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import type { CheckFinding, PlannedCheck } from '#cli/types/engine.ts';
import { FUNCTION_KINDS } from '#cli/config/configurations/postgres/schema.ts';
import type { Migration, MigrationCheck } from '#cli/types/configurations/postgres.ts';
import { qualifyRelation } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { fixLayoutEdits } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { buildMigrationLayout } from '#cli/configurations/database/postgres/checks/layout/banners.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    listRuns,
    listRunEdits,
    listShorterStatements,
} from '#cli/configurations/database/postgres/checks/layout/runs.ts';
import {
    GRANT_GROUPS,
    GRANTS_SECTION,
    PRIVILEGE_ORDER,
    GRANT_RUN_MESSAGE,
    GRANT_KIND_GROUPS,
    GRANT_ORDER_RULES,
    TABLE_GRANT_KINDS,
    PRIVILEGE_ORDER_MESSAGE,
    GRANT_ORDER_EXPLANATIONS,
} from '#cli/config/configurations/postgres/layout.ts';

/**
Select the group of a statement in the Grants section: schema grants and default privileges, table grants, function
revokes, then function grants. A grant on another kind of object belongs to no group.
*/
function selectGroup(statement: SqlStatement): number | undefined {
    if (statement.kind === 'AlterDefaultPrivilegesStmt') return GRANT_GROUPS.indexOf('schema grant');
    if (statement.kind !== 'GrantStmt') return undefined;
    const { objtype = '', is_grant: isGrant = false } = statement.fields;
    let group = GRANT_KIND_GROUPS[objtype];
    if (FUNCTION_KINDS.has(objtype)) group = isGrant ? 'function grant' : 'function revoke';
    return group === undefined ? undefined : GRANT_GROUPS.indexOf(group);
}

function listGroupFindings(migration: Migration, statements: readonly SqlStatement[]): CheckFinding[] {
    let furthest = -1;
    return statements.flatMap((statement) => {
        const group = selectGroup(statement);
        if (group === undefined) return [];
        const reached = furthest;
        furthest = Math.max(furthest, group);
        if (group >= reached) return [];
        const message = `Move this ${GRANT_GROUPS[group] ?? ''} above the ${GRANT_GROUPS[reached] ?? ''}s.`;
        return [
            {
                file: migration.path,
                ...getPosition(migration.text, statement.start),
                rule: GRANT_ORDER_RULES.order,
                message,
            },
        ];
    });
}

function listPrivilegeRanks(statement: SqlStatement<'GrantStmt'>): number[] {
    return listNodeFields(statement.fields.privileges, 'AccessPriv')
        .map(({ priv_name: name = '' }) => PRIVILEGE_ORDER.indexOf(name as (typeof PRIVILEGE_ORDER)[number]))
        .filter((rank) => rank !== -1);
}

/**
Tell whether a table grant lists its privileges out of order, or comes after a grant on the same table whose first
privilege comes later. It records the first privilege of each grant in `reached`.
*/
function isPrivilegeOrderBroken(statement: SqlStatement<'GrantStmt'>, reached: Map<string, number>): boolean {
    const ranks = listPrivilegeRanks(statement);
    const isSorted = ranks.every((rank, index) => index === 0 || rank > (ranks[index - 1] ?? -1));
    const [first] = ranks;
    if (statement.fields.is_grant !== true || first === undefined) return !isSorted;
    const tables = listNodeFields(statement.fields.objects, 'RangeVar').map((relation) => qualifyRelation(relation));
    const isEarlier = tables.some((table) => first < (reached.get(table) ?? -1));
    for (const table of tables) reached.set(table, Math.max(reached.get(table) ?? -1, first));
    return !isSorted || isEarlier;
}

function listPrivilegeFindings(migration: Migration, statements: readonly SqlStatement[]): CheckFinding[] {
    const reached = new Map<string, number>();
    return statements.flatMap((statement) => {
        if (statement.kind !== 'GrantStmt' || !TABLE_GRANT_KINDS.has(statement.fields.objtype ?? '')) return [];
        if (!isPrivilegeOrderBroken(statement, reached)) return [];
        return [
            {
                file: migration.path,
                ...getPosition(migration.text, statement.start),
                rule: GRANT_ORDER_RULES.privileges,
                message: PRIVILEGE_ORDER_MESSAGE,
            },
        ];
    });
}

function isColumnOrderBroken(statement: SqlStatement<'GrantStmt'>, order: readonly string[]): boolean {
    return listNodeFields(statement.fields.privileges, 'AccessPriv').some(({ cols }) => {
        const ranks = listNodeFields(cols, 'String').map(({ sval = '' }) => order.indexOf(sval));
        return !ranks.includes(-1) && ranks.some((rank, index) => index > 0 && rank < (ranks[index - 1] ?? -1));
    });
}

/**
Report a granted column list that leaves the order of its table's columns. A table whose columns the schema replay
does not know, or a list that names a column the replay does not know, is left alone.
*/
function listColumnFindings(
    migration: Migration,
    statements: readonly SqlStatement[],
    columns: ReadonlyMap<string, readonly string[]>,
): CheckFinding[] {
    return statements.flatMap((statement) => {
        if (statement.kind !== 'GrantStmt') return [];
        return listNodeFields(statement.fields.objects, 'RangeVar')
            .map((relation) => qualifyRelation(relation))
            .flatMap((table) => {
                const order = columns.get(table);
                if (order === undefined || !isColumnOrderBroken(statement, order)) return [];
                const message = `List the columns in the order ${table} defines them.`;
                return [
                    {
                        file: migration.path,
                        ...getPosition(migration.text, statement.start),
                        rule: GRANT_ORDER_RULES.columns,
                        message,
                    },
                ];
            });
    });
}

function listGrantLengthFindings(migration: Migration, statements: readonly SqlStatement[]): CheckFinding[] {
    const runs = listRuns(migration.text, statements, (statement) => {
        const group = selectGroup(statement);
        return group === undefined || GRANT_GROUPS[group]?.startsWith('function') !== true ? undefined : group;
    });
    return listShorterStatements(migration.text, runs).map((statement) => {
        const kind = statement.kind === 'GrantStmt' && statement.fields.is_grant === true ? 'GRANT' : 'REVOKE';
        const message = `Sort this run of ${kind} statements by length, shortest first.`;
        return {
            file: migration.path,
            ...getPosition(migration.text, statement.start),
            rule: GRANT_ORDER_RULES.length,
            message,
            fixable: true,
        };
    });
}

/**
List the statements of the Grants sections of a migration, in file order.
*/
function listGrantStatements(migration: Migration): SqlStatement[] {
    return buildMigrationLayout(migration)
        .sections.filter(({ name }) => name === GRANTS_SECTION)
        .flatMap(({ statements }) => statements);
}

async function checkGrantOrder(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = await readParsedMigrations(session, planned);
    const { columns } = buildDatabaseSchema(migrations, session.cache);
    return listUnfrozenMigrations(migrations, planned).flatMap((migration) => {
        const statements = listGrantStatements(migration);
        return [
            ...listGroupFindings(migration, statements),
            ...listPrivilegeFindings(migration, statements),
            ...listColumnFindings(migration, statements, columns),
            ...listGrantLengthFindings(migration, statements),
        ];
    });
}

/**
List the edits that sort each run of revokes and grants by length, shortest first.
*/
function listGrantRunEdits(migration: Migration): LayoutEdit[] {
    const statements = listGrantStatements(migration);
    const runs = listRuns(migration.text, statements, (statement) => {
        const group = selectGroup(statement);
        return group === undefined || GRANT_GROUPS[group]?.startsWith('function') !== true ? undefined : group;
    });
    return listRunEdits(migration.text, runs, GRANT_ORDER_RULES.length, GRANT_RUN_MESSAGE);
}

export const POSTGRES_GRANT_ORDER_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/grant-order': {
        check: checkGrantOrder,
        fix: (session, planned) => fixLayoutEdits(session, planned, [listGrantRunEdits], 'reordered'),
        explanations: GRANT_ORDER_EXPLANATIONS,
    },
};
