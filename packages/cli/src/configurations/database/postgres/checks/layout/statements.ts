import type { Node, RangeVar } from '@pgsql/types';
import { escapeRegExp } from '#cli/system/patterns.ts';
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

type CheckFunction = { statement: SqlStatement; qualified: string; name: string };

function listCheckFunctions(layout: MigrationLayout): CheckFunction[] {
    return layout.sections
        .filter(({ name }) => name === CHECK_FUNCTIONS_SECTION)
        .flatMap(({ statements }) => statements)
        .flatMap((statement) => {
            if (statement.kind !== 'CreateFunctionStmt') return [];
            const names = listNodeFields(statement.fields.funcname, 'String').map(({ sval = '' }) => sval);
            const name = names.at(-1) ?? '';
            return [{ statement, name, qualified: qualifyName(names.length > 1 ? names[0] : undefined, name) }];
        });
}

function callsFunction(text: string, caller: CheckFunction, callee: CheckFunction): boolean {
    const schema = escapeRegExp(callee.qualified.slice(0, -callee.name.length - 1));
    const call = new RegExp(String.raw`(?<![\w$.])(?:${schema}\.)?${escapeRegExp(callee.name)}\s*\(`, 'iu');
    return call.test(text.slice(caller.statement.start, caller.statement.end));
}

/**
List the check functions that the tables of a migration need: those that a table calls, and those that a required check
function calls, because Postgres needs each of them before the table.
*/
function listRequiredFunctions(migration: Migration, functions: readonly CheckFunction[]): Set<CheckFunction> {
    const calls = listTableCalls(migration);
    const required = new Set(
        functions.filter(({ qualified, name }) => calls.qualified.has(qualified) || calls.bare.has(name)),
    );
    let isGrowing = required.size > 0;
    while (isGrowing) {
        const reached = functions.filter(
            (callee) =>
                !required.has(callee) && [...required].some((caller) => callsFunction(migration.text, caller, callee)),
        );
        for (const callee of reached) required.add(callee);
        isGrowing = reached.length > 0;
    }
    return required;
}

function listCheckFunctionFindings(migration: Migration, layout: MigrationLayout): CheckFinding[] {
    const functions = listCheckFunctions(layout);
    const required = listRequiredFunctions(migration, functions);
    return functions
        .filter((checkFunction) => !required.has(checkFunction))
        .map(({ statement, qualified }) => {
            const message = `No table in this migration needs ${qualified}. Move it to Internal functions.`;
            return buildFinding(migration, statement, SECTION_RULES.checkFunction, message);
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

// A policy carries the roles of its TO, and a line that turns on row level security carries none.
type SecuredTable = { table: string; roles: string | undefined };

function readSecuredTable(statement: SqlStatement): SecuredTable | undefined {
    if (statement.kind === 'AlterTableStmt')
        return { table: qualifyTable(statement.fields.relation), roles: undefined };
    if (statement.kind !== 'CreatePolicyStmt' && statement.kind !== 'AlterPolicyStmt') return undefined;
    const roles = listNodeFields(statement.fields.roles, 'RoleSpec').map(
        ({ rolename = '', roletype = '' }) => rolename || roletype,
    );
    return { table: qualifyTable(statement.fields.table), roles: roles.join(',') };
}

// The furthest table that the lines turning on row level security, under the empty key, and the policies of each role
// have reached in the order of the tables.
type SecurityOrder = { order: string[]; reached: Map<string, number>; isAfterPolicy: boolean };

function listSecurityMessages(secured: SecuredTable, state: SecurityOrder): string[] {
    const { table, roles } = secured;
    const key = roles ?? '';
    const rank = state.order.indexOf(table);
    const reached = state.reached.get(key) ?? -1;
    const messages = [
        ...(roles === undefined && state.isAfterPolicy ? [ROW_SECURITY_FIRST_MESSAGE] : []),
        ...(rank !== -1 && rank < reached ? [TABLE_ORDER_MESSAGE] : []),
    ];
    state.reached.set(key, Math.max(reached, rank));
    state.isAfterPolicy ||= roles !== undefined;
    return messages;
}

/**
Report row level security turned on after a policy, and tables that leave the order in which the migration creates
them. The lines that turn on row level security keep that order, and so do the policies of each role.
*/
function listRowSecurityFindings(migration: Migration, layout: MigrationLayout, order: string[]): CheckFinding[] {
    const state: SecurityOrder = { order, reached: new Map(), isAfterPolicy: false };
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
