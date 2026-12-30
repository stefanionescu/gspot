import type { Node } from '@pgsql/types';
import { getSqlValue } from '#cli/parsers/code/sql/values.ts';
import { listSqlUses } from '#cli/parsers/code/sql/references.ts';
import { listPostgresTokens } from '#cli/parsers/code/sql/tokens.ts';
import { SCHEMA_NAME_INDEX } from '#cli/config/configurations/postgres/schema.ts';
import { walkSqlNodes, listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { TRIGGER_FIELD, DEPENDENCY_RULES } from '#cli/config/configurations/postgres/dependencies.ts';
import { getArgumentValue } from '#cli/configurations/database/postgres/checks/dependencies/calls.ts';

import {
    getSqlName,
    getRelationName,
    quoteIdentifier,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type {
    SqlUse,
    SqlOrigin,
    SqlCommand,
    SqlStatement,
    SqlNodeFields,
    RelationScope,
} from '#cli/types/parsers/sql.ts';
import type {
    RowTrigger,
    SqlArgument,
    QueryContext,
    SqlDeclaration,
    DependencyTrace,
} from '#cli/types/configurations/postgres/dependencies.ts';
import {
    buildLookup,
    matchDependency,
    requestEvidence,
    reportDependency,
    buildTriggerCaller,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';

function getRowName(expression: Node | undefined): string | undefined {
    let node = expression;
    while (node !== undefined && 'FuncCall' in node) {
        const { funcname, args = [] } = node.FuncCall;
        if (!['to_jsonb', 'to_json', 'row_to_json'].includes(getSqlName(funcname))) return undefined;
        node = args[0];
    }
    if (node === undefined || !('ColumnRef' in node)) return undefined;
    const names = listNodeFields(node.ColumnRef.fields, 'String');
    if (names.length !== 1) return undefined;
    return getSqlName(node.ColumnRef.fields);
}

function findQualifier(
    context: QueryContext,
    use: Extract<SqlUse, { kind: 'field' }>,
    column: string,
): string | undefined {
    if (use.names.length > 1) return use.names.at(SCHEMA_NAME_INDEX);
    if (use.scope.aliases.size !== 1 || use.scope.visible.has(column)) return undefined;
    if (context.variables.has(column) || context.values.has(column)) return undefined;
    return use.scope.aliases.keys().next().value;
}

function getJsonRow(context: QueryContext, expression: Node | undefined): string | undefined {
    const variable = getRowName(expression);
    if (variable !== undefined) return context.rows.get(variable) ?? variable;
    if (expression !== undefined && 'ColumnRef' in expression) return getSqlName(expression.ColumnRef.fields);
    return undefined;
}

function checkJsonKey(
    context: QueryContext,
    use: Extract<SqlUse, { kind: 'expression' }>,
    row: string,
    key: SqlCommand,
): void {
    const origin = key.origin(0);
    if (row === 'new' || row === 'old') {
        checkRowField(context, origin, row, key.text);
        return;
    }
    const table = findRow(context, use.scope, row, origin);
    if (table !== undefined) checkColumn(context, origin, table, key.text);
    else if (use.expression.rexpr !== undefined && 'A_Const' in use.expression.rexpr)
        requestEvidence(context, origin, `Test that the JSON value in ${row} has the key ${key.text}.`);
}

function hasRow(trigger: RowTrigger, row: string): boolean {
    if (trigger.fields.row !== true || trigger.event === 'TRUNCATE') return false;
    if (row === 'old') return trigger.event !== 'INSERT';
    return trigger.event !== 'DELETE';
}

function checkColumn(
    context: Pick<QueryContext, 'trace' | 'caller' | 'mode'>,
    origin: SqlOrigin,
    table: SqlDeclaration,
    column: string,
): void {
    const { trigger } = context.caller;
    if (context.mode === 'trigger' && trigger?.relation.id === table.id && !trigger.reads.has(column))
        trigger.reads.set(column, origin);
    if (table.fields === undefined || table.fields.has(column)) return;
    const target = `${table.name}.${quoteIdentifier(column)}`;
    reportDependency(context, origin, DEPENDENCY_RULES.field, {
        target,
        message: `the missing field ${target}. Check the column and the trigger arguments.`,
    });
}

function checkRowField(context: QueryContext, origin: SqlOrigin, row: string, field: string): void {
    const { trigger } = context.caller;
    if (trigger === undefined) throw new Error('Missing trigger for row validation.');
    if (hasRow(trigger, row)) {
        checkColumn(context, origin, trigger.relation, field);
    } else {
        const target = row.toUpperCase();
        reportDependency(context, origin, DEPENDENCY_RULES.field, {
            target,
            message: `${target}, which this event does not supply. Guard that read by event.`,
        });
    }
}

// In a formatted command the column and its qualifier can come from different
// files. Map the last word back through %I to the defining trigger argument.
function getFieldOrigin(context: QueryContext, use: Extract<SqlUse, { kind: 'field' }>): SqlOrigin {
    const { source } = context;
    const start = source.offset(use.location);
    if (use.names.length === 1) return source.origin(start);
    const words = listPostgresTokens(source.text.slice(start));
    const identifiers = words.filter((word) => !['.', '(', ')'].includes(word.text));
    const field = identifiers[use.names.length - 1];
    return source.origin(start + (field?.start ?? 0));
}

function checkQualifiedField(
    context: QueryContext,
    { name, column }: { name: string; column: string },
    use: Extract<SqlUse, { kind: 'field' }>,
    origin: SqlOrigin,
): void {
    const { scope, names } = use;
    const row = context.rows.get(name) ?? name;
    if (['new', 'old'].includes(row) && !scope.aliases.has(name)) {
        if (names.length > 1) checkRowField(context, origin, row, column);
        return;
    }
    if (names.length === 1 && scope.tables.has(name)) return;
    const relation = findRow(context, scope, name, origin);
    if (relation !== undefined) checkColumn(context, origin, relation, column);
}

function addRowTypes(variables: Map<string, string>, row: SqlDeclaration, alias: string, scope: RelationScope): void {
    variables.set(quoteIdentifier(alias), row.name);
    if (row.fields === undefined) return;
    for (const [column, type] of row.fields) {
        const field = quoteIdentifier(column);
        variables.set(`${quoteIdentifier(alias)}.${field}`, type);
        if (scope.aliases.size === 1 && !variables.has(field)) variables.set(field, type);
    }
}

function listRowAliases(callArguments: SqlArgument[], scope: RelationScope): Set<string> {
    const names = new Set<string>();
    if (scope.rows.size === 0) return names;
    const nodes = callArguments.map((argument) => argument.node);
    for (const [kind, fields] of walkSqlNodes(nodes)) {
        if (kind !== 'ColumnRef') continue;
        const column: SqlNodeFields['ColumnRef'] = fields;
        const [alias] = listNodeFields(column.fields, 'String');
        const name = alias?.sval ?? '';
        if (scope.rows.has(name) && scope.visible.has(name)) names.add(name);
    }
    return names;
}

function findRow(
    context: QueryContext,
    scope: RelationScope,
    alias: string,
    origin: SqlOrigin,
): SqlDeclaration | undefined {
    const relation = scope.aliases.get(alias);
    const { trigger } = context.caller;
    if (relation === undefined) return undefined;
    if (relation.schemaname === undefined && trigger?.transitions.has(relation.relname ?? '') === true)
        return trigger.relation;
    const lookup = buildLookup({ name: getRelationName(relation), kind: 'relation' }, origin, context.search);
    return matchDependency(lookup, context.trace.state).declaration;
}

export function getCallContext(context: QueryContext, scope: RelationScope, origin: SqlOrigin): QueryContext {
    if (scope.aliases.size === 0) return context;
    const variables = new Map(context.variables);
    for (const alias of scope.aliases.keys()) {
        if (!scope.visible.has(alias)) continue;
        const row = findRow(context, scope, alias, origin);
        if (row === undefined) continue;
        addRowTypes(variables, row, alias, scope);
    }
    return { ...context, variables };
}

// A VALUES row supplies its arguments together. Never mix a command from one row with the reads from another.
export function listArgumentRows(
    context: QueryContext,
    scope: RelationScope,
    callArguments: SqlArgument[],
): QueryContext[] {
    const aliases = listRowAliases(callArguments, scope);
    if (aliases.size !== 1) return [context];
    const [alias = ''] = aliases;
    const table = scope.rows.get(alias);
    const source = table?.subquery;
    if (source === undefined || !('SelectStmt' in source)) return [context];
    const columns = listNodeFields(table?.alias?.colnames, 'String');
    const rows = listNodeFields(source.SelectStmt.valuesLists, 'List');
    return rows.map((row) => {
        const values = new Map(context.values);
        const entries = row.items ?? [];
        for (const [index, entry] of entries.entries()) {
            const column = columns[index]?.sval ?? `column${String(index + 1)}`;
            const value = getArgumentValue(context, entry);
            values.set(JSON.stringify([alias, column]), value);
        }
        return { ...context, values };
    });
}

export function setRowAlias(context: QueryContext, expression: Node | undefined, target: string): void {
    const name = getRowName(expression);
    if (name === undefined) context.rows.delete(target);
    else context.rows.set(target, context.rows.get(name) ?? name);
}

export function checkTriggerField(context: QueryContext, use: Extract<SqlUse, { kind: 'field' }>): void {
    const column = use.names.at(-1);
    if (column === undefined) return;
    const name = findQualifier(context, use, column);
    if (name === undefined) return;
    const origin = getFieldOrigin(context, use);
    checkQualifiedField(context, { name, column }, use, origin);
}

export function checkJsonField(context: QueryContext, use: Extract<SqlUse, { kind: 'expression' }>): void {
    const { name, lexpr, rexpr } = use.expression;
    const operator = listNodeFields(name, 'String')[0]?.sval;
    if (operator === undefined || !['->', '->>', '?'].includes(operator)) return;
    const row = getJsonRow(context, lexpr);
    if (row === undefined) return;
    const key = getSqlValue(rexpr, context.source, context.values);
    if (key !== undefined) checkJsonKey(context, use, row, key);
}

/**
PostgreSQL binds the trigger definition to column numbers. Its procedural body reads
names at execution, after any intervening table changes or function replacements.
*/
export function checkTriggerReads(trace: DependencyTrace, trigger: RowTrigger): void {
    if (trigger.reads.size === 0) return;
    const caller = buildTriggerCaller(trigger);
    for (const [column, origin] of trigger.reads) {
        checkColumn({ trace, caller, mode: 'statement' }, origin, trigger.relation, column);
    }
}

export function checkTriggerHeader(context: QueryContext, statement: SqlStatement): void {
    const { trigger } = context.caller;
    if (trigger === undefined) throw new Error('Missing trigger for row validation.');
    for (const { sval } of listNodeFields(trigger.fields.columns, 'String')) {
        if (sval !== undefined) checkColumn(context, trigger.origin, trigger.relation, sval);
    }
    for (const use of listSqlUses(statement)) {
        if (use.kind === 'field') checkTriggerField(context, use);
    }
}

export function checkTriggerArguments(context: QueryContext): void {
    const { trigger } = context.caller;
    if (trigger === undefined) throw new Error('Missing trigger for argument validation.');
    for (const argument of trigger.arguments) {
        for (const match of argument.text.matchAll(TRIGGER_FIELD)) {
            const column = match[1];
            if (column !== undefined) checkColumn(context, argument.origin(match.index + 1), trigger.relation, column);
        }
    }
}
