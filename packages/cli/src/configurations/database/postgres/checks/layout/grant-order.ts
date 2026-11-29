import type { Session } from '#cli/types/tools.ts';
import { listNodeFields } from '#cli/parsers/code/sql.ts';
import type { SqlStatement } from '#cli/types/parsers.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { FUNCTION_KINDS } from '#cli/config/configurations/postgres/schema.ts';
import type { Migration, LayoutEdit } from '#cli/types/configurations/database.ts';
import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { fixLayoutEdits } from '#cli/configurations/database/postgres/checks/layout/rewrite.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { readMigrationLayout } from '#cli/configurations/database/postgres/checks/layout/banners.ts';
import { GRANT_ORDER_EXPLANATIONS } from '#cli/configurations/database/postgres/checks/layout/explanations.ts';

import {
    readParsedMigrations,
    buildStatementFinding,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    RUN_GAP,
    GRANT_GROUPS,
    GRANTS_SECTION,
    WHITESPACE_RUN,
    PRIVILEGE_ORDER,
    GRANT_RUN_MESSAGE,
    GRANT_KIND_GROUPS,
    GRANT_ORDER_RULES,
    TABLE_GRANT_KINDS,
    PRIVILEGE_ORDER_MESSAGE,
} from '#cli/config/configurations/postgres/layout.ts';

type GrantStatement = SqlStatement<'GrantStmt'>;

/**
Read the group of a statement in the Grants section: schema grants and default privileges, table grants, function
revokes, then function grants. A grant on another kind of object belongs to no group.
*/
function readGroup(statement: SqlStatement): number | undefined {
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
        const group = readGroup(statement);
        if (group === undefined) return [];
        const reached = furthest;
        furthest = Math.max(furthest, group);
        if (group >= reached) return [];
        const message = `Move this ${GRANT_GROUPS[group] ?? ''} above the ${GRANT_GROUPS[reached] ?? ''}s.`;
        return [buildStatementFinding(migration, statement, GRANT_ORDER_RULES.order, message)];
    });
}

function listPrivilegeRanks(statement: GrantStatement): number[] {
    return listNodeFields(statement.fields.privileges, 'AccessPriv')
        .map(({ priv_name: name = '' }) => PRIVILEGE_ORDER.indexOf(name as (typeof PRIVILEGE_ORDER)[number]))
        .filter((rank) => rank !== -1);
}

function listTables(statement: GrantStatement): string[] {
    return listNodeFields(statement.fields.objects, 'RangeVar').map(({ schemaname, relname }) =>
        qualifyName(schemaname, relname),
    );
}

/**
Tell whether a table grant lists its privileges out of order, or comes after a grant on the same table whose first
privilege comes later. It records the first privilege of each grant in `reached`.
*/
function breaksPrivilegeOrder(statement: GrantStatement, reached: Map<string, number>): boolean {
    const ranks = listPrivilegeRanks(statement);
    const isSorted = ranks.every((rank, index) => index === 0 || rank > (ranks[index - 1] ?? -1));
    const [first] = ranks;
    if (statement.fields.is_grant !== true || first === undefined) return !isSorted;
    const tables = listTables(statement);
    const isEarlier = tables.some((table) => first < (reached.get(table) ?? -1));
    for (const table of tables) reached.set(table, Math.max(reached.get(table) ?? -1, first));
    return !isSorted || isEarlier;
}

function listPrivilegeFindings(migration: Migration, statements: readonly SqlStatement[]): CheckFinding[] {
    const reached = new Map<string, number>();
    return statements.flatMap((statement) => {
        if (statement.kind !== 'GrantStmt' || !TABLE_GRANT_KINDS.has(statement.fields.objtype ?? '')) return [];
        if (!breaksPrivilegeOrder(statement, reached)) return [];
        return [buildStatementFinding(migration, statement, GRANT_ORDER_RULES.privileges, PRIVILEGE_ORDER_MESSAGE)];
    });
}

function breaksColumnOrder(statement: GrantStatement, order: readonly string[]): boolean {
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
    columns: ReadonlyMap<string, string[]>,
): CheckFinding[] {
    return statements.flatMap((statement) => {
        if (statement.kind !== 'GrantStmt') return [];
        return listTables(statement).flatMap((table) => {
            const order = columns.get(table);
            if (order === undefined || !breaksColumnOrder(statement, order)) return [];
            const message = `List the columns in the order ${table} defines them.`;
            return [buildStatementFinding(migration, statement, GRANT_ORDER_RULES.columns, message)];
        });
    });
}

/**
Measure a statement as one line: its text with each run of whitespace written as one space.
*/
function measureStatement(text: string, statement: SqlStatement): number {
    return text.slice(statement.start, statement.end).replaceAll(WHITESPACE_RUN, ' ').length;
}

function readRunGroup(statement: SqlStatement): number | undefined {
    const group = readGroup(statement);
    return group === undefined || GRANT_GROUPS[group]?.startsWith('function') !== true ? undefined : group;
}

/**
List the runs of function revokes and of function grants: statements of one of the two groups with only a line break
between neighbors. A blank line or a comment ends a run.
*/
function listGrantRuns(text: string, statements: readonly SqlStatement[]): SqlStatement[][] {
    const runs: SqlStatement[][] = [];
    for (const [index, statement] of statements.entries()) {
        const group = readRunGroup(statement);
        if (group === undefined) continue;
        const previous = statements[index - 1];
        const run = runs.at(-1);
        const isNeighbor = previous !== undefined && run?.at(-1) === previous && readRunGroup(previous) === group;
        if (isNeighbor && RUN_GAP.test(text.slice(previous.end, statement.start))) run.push(statement);
        else runs.push([statement]);
    }
    return runs;
}

function listLengthFindings(migration: Migration, statements: readonly SqlStatement[]): CheckFinding[] {
    return listGrantRuns(migration.text, statements).flatMap((run) =>
        run.flatMap((statement, index) => {
            const previous = run[index - 1];
            if (previous === undefined) return [];
            if (measureStatement(migration.text, statement) >= measureStatement(migration.text, previous)) return [];
            const kind = statement.kind === 'GrantStmt' && statement.fields.is_grant === true ? 'GRANT' : 'REVOKE';
            const message = `Sort this run of ${kind} statements by length, shortest first.`;
            return [
                { ...buildStatementFinding(migration, statement, GRANT_ORDER_RULES.length, message), fixable: true },
            ];
        }),
    );
}

/**
List the statements of the Grants sections of a migration, in file order.
*/
function listGrantStatements(migration: Migration): SqlStatement[] {
    return readMigrationLayout(migration)
        .sections.filter(({ name }) => name === GRANTS_SECTION)
        .flatMap(({ statements }) => statements);
}

async function checkGrantOrder(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = await readParsedMigrations(session, planned);
    const { columns } = buildDatabaseSchema(migrations);
    return listUnfrozenMigrations(migrations, planned).flatMap((migration) => {
        const statements = listGrantStatements(migration);
        return [
            ...listGroupFindings(migration, statements),
            ...listPrivilegeFindings(migration, statements),
            ...listColumnFindings(migration, statements, columns),
            ...listLengthFindings(migration, statements),
        ];
    });
}

/**
List the edits that sort each run of revokes and grants by length, shortest first. The text between the members of a
run, a semicolon and a line break, stays as it is.
*/
function listRunEdits(migration: Migration): LayoutEdit[] {
    const { text } = migration;
    return listGrantRuns(text, listGrantStatements(migration)).flatMap((run) => {
        const [first, second] = run;
        const last = run.at(-1);
        if (first === undefined || second === undefined || last === undefined) return [];
        const order = run.toSorted((one, other) => measureStatement(text, one) - measureStatement(text, other));
        if (order.every((statement, index) => statement === run[index])) return [];
        const gap = text.slice(first.end, second.start);
        const form = order.map((statement) => text.slice(statement.start, statement.end)).join(gap);
        return [
            {
                rule: GRANT_ORDER_RULES.length,
                message: GRANT_RUN_MESSAGE,
                range: { start: first.start, end: last.end },
                form,
            },
        ];
    });
}

export const POSTGRES_GRANT_ORDER_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/grant-order': {
        check: checkGrantOrder,
        fix: (session, planned) => fixLayoutEdits(session, planned, [listRunEdits], 'reordered'),
        explanations: GRANT_ORDER_EXPLANATIONS,
    },
};
