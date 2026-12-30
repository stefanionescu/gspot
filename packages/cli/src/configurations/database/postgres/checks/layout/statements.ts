import type { Node } from '@pgsql/types';
import type { CheckFinding } from '#cli/types/engine.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { SqlStatement } from '#cli/types/parsers/sql.ts';
import { REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import type { LayoutEdit } from '#cli/types/configurations/shared.ts';
import { KEYWORD_ROLES } from '#cli/config/configurations/postgres/schema.ts';
import type { Migration } from '#cli/types/configurations/postgres/schema.ts';
import { walkSqlNodes, listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { buildMigrationLayout } from '#cli/configurations/database/postgres/checks/layout/banners.ts';
import { qualifyNameList, qualifyRelation } from '#cli/configurations/database/postgres/checks/schema/names.ts';

import {
    listRuns,
    listRunEdits,
    listShorterStatements,
} from '#cli/configurations/database/postgres/checks/layout/runs.ts';
import type {
    TableCalls,
    SecurityOrder,
    CheckFunction,
    MigrationLayout,
} from '#cli/types/configurations/postgres/layout.ts';
import {
    SECTION_RULES,
    TABLE_ORDER_MESSAGE,
    ROW_SECURITY_SECTION,
    ROW_SECURITY_SUBTYPES,
    CHECK_FUNCTIONS_SECTION,
    ROW_SECURITY_RUN_MESSAGE,
    ROW_SECURITY_FIRST_MESSAGE,
} from '#cli/config/configurations/postgres/sections.ts';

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
            const funcname = fields['funcname'] as Node[] | undefined;
            const qualified = qualifyNameList(funcname);
            if (listNodeFields(funcname, 'String').length > 1) calls.qualified.add(qualified);
            else calls.bare.add(qualified.slice(qualified.indexOf('.') + 1));
        }
    }
    return calls;
}

function listCheckFunctions(layout: MigrationLayout): CheckFunction[] {
    return layout.sections
        .filter(({ name }) => name === CHECK_FUNCTIONS_SECTION)
        .flatMap(({ statements }) => statements)
        .flatMap((statement) => {
            if (statement.kind !== 'CreateFunctionStmt') return [];
            const qualified = qualifyNameList(statement.fields.funcname);
            return [{ statement, name: qualified.slice(qualified.indexOf('.') + 1), qualified }];
        });
}

function isFunctionCalled(text: string, caller: CheckFunction, callee: CheckFunction): boolean {
    const schema = callee.qualified
        .slice(0, callee.qualified.indexOf('.'))
        .replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
    const name = callee.name.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
    const call = new RegExp(String.raw`(?<![\w$.])(?:${schema}\.)?${name}\s*\(`, 'iu');
    return call.test(text.slice(caller.statement.start, caller.statement.end));
}

/**
List the check functions that the tables of a migration need: those that a table calls, and those that a required check
function calls, because PostgreSQL needs each of them before the table.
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
                !required.has(callee) &&
                [...required].some((caller) => isFunctionCalled(migration.text, caller, callee)),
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
            return {
                file: migration.path,
                ...getPosition(migration.text, statement.start),
                rule: SECTION_RULES.checkFunction,
                message,
            };
        });
}

function listAlterationFindings(migration: Migration, created: ReadonlySet<string>): CheckFinding[] {
    return migration.statements.flatMap((statement) => {
        if (statement.kind !== 'AlterTableStmt') return [];
        const table = qualifyRelation(statement.fields.relation);
        const commands = listNodeFields(statement.fields.cmds, 'AlterTableCmd');
        if (!created.has(table) || commands.every(({ subtype }) => ROW_SECURITY_SUBTYPES.has(subtype ?? ''))) return [];
        const message = `This migration creates ${table}, so put this change in its CREATE TABLE statement.`;
        return [
            {
                file: migration.path,
                ...getPosition(migration.text, statement.start),
                rule: SECTION_RULES.alteration,
                message,
            },
        ];
    });
}

/**
List the messages of a statement of Row Level Security, and record in `state` the furthest table that the policies of
its roles have reached. An `ALTER TABLE` line keeps no table order, because its run sorts by length.
*/
function listSecurityMessages(statement: SqlStatement, state: SecurityOrder): string[] {
    if (statement.kind === 'AlterTableStmt') return state.isAfterPolicy ? [ROW_SECURITY_FIRST_MESSAGE] : [];
    if (statement.kind !== 'CreatePolicyStmt' && statement.kind !== 'AlterPolicyStmt') return [];
    const roles = listNodeFields(statement.fields.roles, 'RoleSpec')
        .map((role) => role.rolename ?? KEYWORD_ROLES[role.roletype ?? ''] ?? '')
        .join(',');
    const rank = state.order.indexOf(qualifyRelation(statement.fields.table));
    const reached = state.reached.get(roles) ?? -1;
    state.reached.set(roles, Math.max(reached, rank));
    state.isAfterPolicy = true;
    return rank !== -1 && rank < reached ? [TABLE_ORDER_MESSAGE] : [];
}

/**
Report row level security turned on after a policy, and a policy that leaves the order in which the migration creates
the tables. The policies of each role keep that order.
*/
function listRowSecurityFindings(
    migration: Migration,
    statements: readonly SqlStatement[],
    order: string[],
): CheckFinding[] {
    const state: SecurityOrder = { order, reached: new Map(), isAfterPolicy: false };
    return statements.flatMap((statement) =>
        listSecurityMessages(statement, state).map((message) => ({
            file: migration.path,
            ...getPosition(migration.text, statement.start),
            rule: SECTION_RULES.rowSecurity,
            message,
        })),
    );
}

/**
Select the key of the run that a statement of Row Level Security joins: the one subtype that its commands hold, so that
`ENABLE`, `DISABLE`, `FORCE`, and `NO FORCE` lines each form their own runs. A statement with two subtypes, or of
another kind, joins no run.
*/
function selectRowSecuritySubtype(statement: SqlStatement): string | undefined {
    if (statement.kind !== 'AlterTableStmt') return undefined;
    const subtypes = new Set(listNodeFields(statement.fields.cmds, 'AlterTableCmd').map(({ subtype }) => subtype));
    const [subtype] = subtypes;
    return subtypes.size === 1 && ROW_SECURITY_SUBTYPES.has(subtype ?? '') ? subtype : undefined;
}

function listRowSecurityStatements(layout: MigrationLayout): SqlStatement[] {
    return layout.sections.filter(({ name }) => name === ROW_SECURITY_SECTION).flatMap(({ statements }) => statements);
}

function listSecurityLengthFindings(migration: Migration, statements: readonly SqlStatement[]): CheckFinding[] {
    const runs = listRuns(migration.text, statements, selectRowSecuritySubtype);
    return listShorterStatements(migration.text, runs).map((statement) => ({
        file: migration.path,
        ...getPosition(migration.text, statement.start),
        rule: SECTION_RULES.rowSecurityLength,
        message: ROW_SECURITY_RUN_MESSAGE,
        fixable: true,
    }));
}

/**
List the edits that sort each run of the `ALTER TABLE` lines of row level security by length, shortest first.
*/
export function listRowSecurityEdits(migration: Migration): LayoutEdit[] {
    const statements = listRowSecurityStatements(buildMigrationLayout(migration));
    const runs = listRuns(migration.text, statements, selectRowSecuritySubtype);
    return listRunEdits(migration.text, runs, SECTION_RULES.rowSecurityLength, ROW_SECURITY_RUN_MESSAGE);
}

/**
Report the statements inside the sections of a migration that break its layout: a check function that no table calls,
a change to a table that the migration creates, row level security out of order, and a run of its lines out of length
order.
*/
export function listStatementFindings(migration: Migration, layout: MigrationLayout): CheckFinding[] {
    const order = migration.statements.flatMap((statement) =>
        statement.kind === 'CreateStmt' ? [qualifyRelation(statement.fields.relation)] : [],
    );
    const rowSecurity = listRowSecurityStatements(layout);
    return [
        ...listCheckFunctionFindings(migration, layout),
        ...listAlterationFindings(migration, new Set(order)),
        ...listRowSecurityFindings(migration, rowSecurity, order),
        ...listSecurityLengthFindings(migration, rowSecurity),
    ];
}
