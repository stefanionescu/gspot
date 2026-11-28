import type { Node, RangeVar } from '@pgsql/types';
import type { SqlStatement } from '#cli/types/parsers.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { CheckFinding } from '#cli/types/engine/run.ts';
import { walkSqlNodes, listNodeFields } from '#cli/parsers/code/sql.ts';
import type { Migration, MigrationLayout } from '#cli/types/configurations/database.ts';
import { qualifyName } from '#cli/configurations/database/postgres/checks/schema/names.ts';

import {
    SECTION_RULES,
    TABLE_ORDER_MESSAGE,
    ROW_SECURITY_SECTION,
    ROW_SECURITY_SUBTYPES,
    CHECK_FUNCTIONS_SECTION,
    ROW_SECURITY_FIRST_MESSAGE,
} from '#cli/config/configurations/postgres.ts';

type TableCalls = { qualified: Set<string>; bare: Set<string> };

function qualifyTable(relation: RangeVar | undefined): string {
    return qualifyName(relation?.schemaname, relation?.relname);
}

function buildFinding(migration: Migration, statement: SqlStatement, rule: string, message: string): CheckFinding {
    return { file: migration.path, ...getPosition(migration.text, statement.start), rule, message };
}

/**
List the functions that the tables of a migration call in a check, a default, or a generated column: the qualified
names of the calls that name a schema, and the bare names of the others.
*/
function listTableCalls(migration: Migration): TableCalls {
    const calls: TableCalls = { qualified: new Set(), bare: new Set() };
    for (const statement of migration.statements) {
        if (statement.kind !== 'CreateStmt') continue;
        for (const [kind, fields] of walkSqlNodes(statement.fields.tableElts)) {
            if (kind !== 'FuncCall') continue;
            const names = listNodeFields(fields['funcname'] as Node[] | undefined, 'String').map(
                ({ sval = '' }) => sval,
            );
            if (names.length > 1) calls.qualified.add(names.join('.'));
            else calls.bare.add(names[0] ?? '');
        }
    }
    return calls;
}

function listCheckFunctionFindings(migration: Migration, layout: MigrationLayout): CheckFinding[] {
    const calls = listTableCalls(migration);
    return layout.sections
        .filter(({ name }) => name === CHECK_FUNCTIONS_SECTION)
        .flatMap(({ statements }) => statements)
        .flatMap((statement) => {
            if (statement.kind !== 'CreateFunctionStmt') return [];
            const names = listNodeFields(statement.fields.funcname, 'String').map(({ sval = '' }) => sval);
            const name = names.at(-1) ?? '';
            const qualified = qualifyName(names.length > 1 ? names[0] : undefined, name);
            if (calls.qualified.has(qualified) || calls.bare.has(name)) return [];
            const message = `No table in this migration calls ${qualified}. Move it to Internal functions.`;
            return [buildFinding(migration, statement, SECTION_RULES.checkFunction, message)];
        });
}

function listAlterationFindings(migration: Migration, created: ReadonlySet<string>): CheckFinding[] {
    return migration.statements.flatMap((statement) => {
        if (statement.kind !== 'AlterTableStmt') return [];
        const table = qualifyTable(statement.fields.relation);
        const commands = listNodeFields(statement.fields.cmds, 'AlterTableCmd');
        if (!created.has(table) || commands.every(({ subtype }) => ROW_SECURITY_SUBTYPES.has(subtype ?? ''))) return [];
        const message = `This migration creates ${table}, so put this change in its CREATE TABLE statement.`;
        return [buildFinding(migration, statement, SECTION_RULES.alteration, message)];
    });
}

function readSecuredTable(statement: SqlStatement): { table: string; isPolicy: boolean } | undefined {
    if (statement.kind === 'AlterTableStmt') return { table: qualifyTable(statement.fields.relation), isPolicy: false };
    if (statement.kind === 'CreatePolicyStmt' || statement.kind === 'AlterPolicyStmt')
        return { table: qualifyTable(statement.fields.table), isPolicy: true };
    return undefined;
}

type SecurityOrder = { order: string[]; reached: { policy: number; enable: number }; isAfterPolicy: boolean };

function listSecurityMessages(secured: { table: string; isPolicy: boolean }, state: SecurityOrder): string[] {
    const kind = secured.isPolicy ? 'policy' : 'enable';
    const rank = state.order.indexOf(secured.table);
    const messages = [
        ...(!secured.isPolicy && state.isAfterPolicy ? [ROW_SECURITY_FIRST_MESSAGE] : []),
        ...(rank !== -1 && rank < state.reached[kind] ? [TABLE_ORDER_MESSAGE] : []),
    ];
    state.reached[kind] = Math.max(state.reached[kind], rank);
    state.isAfterPolicy ||= secured.isPolicy;
    return messages;
}

/**
Report row level security turned on after a policy, and tables that leave the order in which the migration creates
them. The lines that turn on row level security and the policies each keep that order.
*/
function listRowSecurityFindings(migration: Migration, layout: MigrationLayout, order: string[]): CheckFinding[] {
    const state: SecurityOrder = { order, reached: { policy: -1, enable: -1 }, isAfterPolicy: false };
    return layout.sections
        .filter(({ name }) => name === ROW_SECURITY_SECTION)
        .flatMap((section) => section.statements)
        .flatMap((statement) => {
            const secured = readSecuredTable(statement);
            if (secured === undefined) return [];
            return listSecurityMessages(secured, state).map((message) =>
                buildFinding(migration, statement, SECTION_RULES.rowSecurity, message),
            );
        });
}

/**
Report the statements inside the sections of a migration that break its layout: a check function that no table calls,
a change to a table that the migration creates, and row level security out of order.
*/
export function listStatementFindings(migration: Migration, layout: MigrationLayout): CheckFinding[] {
    const order = migration.statements.flatMap((statement) =>
        statement.kind === 'CreateStmt' ? [qualifyTable(statement.fields.relation)] : [],
    );
    return [
        ...listCheckFunctionFindings(migration, layout),
        ...listAlterationFindings(migration, new Set(order)),
        ...listRowSecurityFindings(migration, layout, order),
    ];
}
