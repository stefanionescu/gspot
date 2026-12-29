import type {Node} from '@pgsql/types';
import { getSqlValue } from '#cli/parsers/code/sql/values.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { listPostgresTokens } from '#cli/parsers/code/sql/tokens.ts';
import type { SqlUse, SqlOrigin, RelationScope } from '#cli/types/parsers/sql.ts';
import { TRIGGER_FIELD, DEPENDENCY_RULES } from '#cli/config/configurations/postgres/dependencies.ts';
import type { RowTrigger, QueryContext, SqlDeclaration } from '#cli/types/configurations/postgres/dependencies.ts';

import {
    getSqlName,
    getRelationName,
    quoteIdentifier,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import {
    buildLookup,
    findDependency,
    requestEvidence,
    reportDependency,
} from '#cli/configurations/database/postgres/checks/dependencies/lookup.ts';

function getRowName(expression: Node | undefined): string | undefined {
    if (expression === undefined) return undefined;
    if ('ColumnRef' in expression && expression.ColumnRef.fields?.length === 1)
        return getSqlName(expression.ColumnRef.fields);
    if (!('FuncCall' in expression)) return undefined;
    const { funcname, args } = expression.FuncCall;
    const name = getSqlName(funcname);
    if (name !== 'to_jsonb' && name !== 'to_json' && name !== 'row_to_json') return undefined;
    return getRowName(args?.[0]);
}

function hasRow(trigger: RowTrigger, row: string): boolean {
    if (trigger.fields.row !== true || trigger.event === 'TRUNCATE') return false;
    if (row === 'old') return trigger.event !== 'INSERT';
    return trigger.event !== 'DELETE';
}

function checkColumn(context: QueryContext, origin: SqlOrigin, table: SqlDeclaration, column: string): void {
    if (table.fields === undefined || table.fields.has(column)) return;
    const target = `${table.name}.${quoteIdentifier(column)}`;
    reportDependency(context, origin, DEPENDENCY_RULES.field, {
        target,
        message: `the missing field ${target}. Check the column and the trigger arguments.`,
    });
}

function checkRowField(context: QueryContext, origin: SqlOrigin, row: string, field: string): void {
    const trigger = context.caller.trigger!;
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
    const words = listPostgresTokens(source.text.slice(start));
    const field = use.names.at(-1);
    const token = words.findLast(
        (word, index) =>
            index <= use.names.length * 2 && (word.text.toLowerCase() === field || word.text === `"${field ?? ''}"`),
    );
    return source.origin(start + (token?.start ?? 0));
}

export function findRow(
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
    return findDependency(lookup, context.trace.state).declaration;
}

export function rememberRow(context: QueryContext, expression: Node | undefined, target: string): void {
    const name = getRowName(expression);
    if (name === undefined) context.rows.delete(target);
    else context.rows.set(target, context.rows.get(name) ?? name);
}

export function checkTriggerField(context: QueryContext, use: Extract<SqlUse, { kind: 'field' }>): void {
    const { names, scope } = use;
    const column = names.at(-1);
    if (column === undefined) return;
    const alias = names.at(-2);
    if (alias === undefined && (scope.aliases.size !== 1 || context.variables.has(column))) return;
    const name = alias ?? scope.aliases.keys().next().value!;
    const row = context.rows.get(name) ?? name;
    const origin = getFieldOrigin(context, use);
    if ((row === 'new' || row === 'old') && !scope.aliases.has(name)) {
        if (alias !== undefined) checkRowField(context, origin, row, column);
        return;
    }
    const relation = findRow(context, scope, name, origin);
    if (relation !== undefined && (!scope.tables.has(name) || alias !== undefined))
        checkColumn(context, origin, relation, column);
}

export function checkJsonField(
    context: QueryContext,
    use: Extract<SqlUse, { kind: 'expression' }>,
    origin: SqlOrigin,
): void {
    const { name, lexpr, rexpr } = use.expression;
    const op = listNodeFields(name, 'String')[0]?.sval;
    if (op !== '->' && op !== '->>' && op !== '?') return;
    const variable = getRowName(lexpr);
    const key = getSqlValue(rexpr, context.source, context.values);
    if (key === undefined) return;
    if (variable === undefined) {
        if (lexpr !== undefined && 'ColumnRef' in lexpr && rexpr !== undefined && 'A_Const' in rexpr) {
            const source = getSqlName(lexpr.ColumnRef.fields);
            requestEvidence(context, origin, `Test that the JSON value in ${source} has the key ${key.text}.`);
        }
        return;
    }
    const row = context.rows.get(variable) ?? variable;
    if (row === 'new' || row === 'old') {
        checkRowField(context, key.origin(0), row, key.text);
        return;
    }
    const table = findRow(context, use.scope, row, origin);
    if (table !== undefined) checkColumn(context, key.origin(0), table, key.text);
    else if (rexpr !== undefined && 'A_Const' in rexpr)
        requestEvidence(context, origin, `Test that the JSON value in ${row} has the key ${key.text}.`);
}

export function checkTriggerColumns(context: QueryContext): void {
    const trigger = context.caller.trigger!;
    for (const { sval } of listNodeFields(trigger.fields.columns, 'String')) {
        if (sval !== undefined) checkColumn(context, trigger.origin, trigger.relation, sval);
    }
    for (const argument of trigger.args) {
        for (const match of argument.text.matchAll(TRIGGER_FIELD)) {
            checkColumn(context, argument.origin(match.index + 1), trigger.relation, match[1]!);
        }
    }
}
