import type { Node, RangeVar } from '@pgsql/types';
import { findValueAt } from '#cli/system/tables.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { getArrayIndex, getSqlValue } from '#cli/parsers/code/sql/values.ts';
import type { SqlCommand, PlpgsqlQuery } from '#cli/types/parsers/sql.ts';
import type { WriteGuard, RowTrigger, QueryContext } from '#cli/types/configurations/postgres/dependencies.ts';

function listColumnNames(node: Node | undefined): string[] {
    if (node === undefined || !('ColumnRef' in node)) return [];
    return listNodeFields(node.ColumnRef.fields, 'String').map((field) => field.sval ?? '');
}

function listRowColumns(node: Node | undefined, alias: string): string[] {
    if (node === undefined) return [];
    const row = 'RowExpr' in node ? (node.RowExpr.args ?? []) : [node];
    const columns: string[] = [];
    for (const value of row) {
        const [owner, column] = listColumnNames(value);
        if (owner !== alias || column === undefined) return [];
        columns.push(column);
    }
    return columns;
}

function getComparison(node: Node | undefined, left: string, right: string): string[] | undefined {
    if (node === undefined || !('A_Expr' in node)) return undefined;
    const first = listRowColumns(node.A_Expr.lexpr, left);
    const second = listRowColumns(node.A_Expr.rexpr, right);
    if (first.length === 0 || first.length !== second.length) return undefined;
    return first.every((column, index) => second[index] === column) ? first : undefined;
}

function getTransition(relation: Node | undefined, trigger: RowTrigger): RangeVar | undefined {
    if (relation === undefined || !('RangeVar' in relation)) return undefined;
    const row = relation.RangeVar;
    if (row.schemaname !== undefined || !trigger.transitions.has(row.relname ?? '')) return undefined;
    return row;
}

// An empty array stops the next write only if both transition tables are joined
// on the same keys and every selected pair has at least one changed field.
function listTransitionChanges(expression: Node, trigger: RowTrigger): string[] | undefined {
    if (!('SubLink' in expression) || expression.SubLink.subLinkType !== 'ARRAY_SUBLINK') return undefined;
    const select = expression.SubLink.subselect;
    if (select === undefined || !('SelectStmt' in select)) return undefined;
    const { fromClause, whereClause } = select.SelectStmt;
    const [join] = listNodeFields(fromClause, 'JoinExpr');
    if (join?.jointype !== 'JOIN_INNER' || fromClause?.length !== 1) return undefined;
    const left = getTransition(join.larg, trigger);
    const right = getTransition(join.rarg, trigger);
    if (left === undefined || right === undefined || left.relname === right.relname) return undefined;
    const a = left.alias?.aliasname ?? left.relname!;
    const b = right.alias?.aliasname ?? right.relname!;
    if (findValueAt(join.quals, ['A_Expr', 'name', 0, 'String', 'sval']) !== '=') return undefined;
    const key = getComparison(join.quals, a, b) ?? getComparison(join.quals, b, a);
    if (key === undefined || findValueAt(whereClause, ['A_Expr', 'kind']) !== 'AEXPR_DISTINCT') return undefined;
    const columns = getComparison(whereClause, a, b) ?? getComparison(whereClause, b, a);
    return columns === undefined ? undefined : [...key, ...columns];
}

function evaluateGuard(node: Node, context: QueryContext): boolean | string[] | undefined {
    if ('BoolExpr' in node) {
        const { args, boolop } = node.BoolExpr;
        const tests = args?.map((arg) => evaluateGuard(arg, context)) ?? [];
        if (boolop === 'NOT_EXPR') return typeof tests[0] === 'boolean' ? !tests[0] : undefined;
        const isStops = boolop === 'OR_EXPR';
        if (tests.includes(isStops)) return isStops;
        return tests.every((test) => test === !isStops) ? !isStops : undefined;
    }
    if ('A_Const' in node && node.A_Const.boolval !== undefined) return node.A_Const.boolval.boolval === true;
    if (!('A_Expr' in node)) return undefined;
    const { lexpr, rexpr, name, kind } = node.A_Expr;
    const operator = findValueAt(name, [0, 'String', 'sval']);
    const left = getSqlValue(lexpr, context.source, context.values)?.text;
    const right = getSqlValue(rexpr, context.source, context.values)?.text;
    if (kind !== 'AEXPR_OP') return undefined;
    if (right === '{}' && operator === '<>') return context.transitions.get(listColumnNames(lexpr)[0] ?? '');
    if (left === undefined || right === undefined) return undefined;
    if (operator === '=') return left === right;
    if (operator === '<>') return left !== right;
    return undefined;
}

export function recordCondition(context: QueryContext, expression: Node, query: PlpgsqlQuery): void {
    const { source, statement, target } = query;
    const { trigger } = context.caller;
    if (target !== undefined && trigger !== undefined) {
        const changes = listTransitionChanges(expression, trigger);
        if (changes === undefined) {
            context.transitions.delete(target);
        } else {
            context.transitions.set(target, changes);
        }
    }
    if (statement?.kind === 'fori') {
        const index = getArrayIndex(expression, context.values);
        if (index !== undefined) context.bounds.set(source.text, index);
    }
    if (statement?.kind !== 'if') return;
    const value = evaluateGuard(expression, context);
    if (value === undefined) context.predicates.delete(source.text);
    else context.predicates.set(source.text, value);
}

export function getBranch(guards: PlpgsqlQuery['guards'], context: QueryContext): WriteGuard | false {
    const guard: WriteGuard = {};
    for (const { statement, branch } of guards) {
        if (statement.kind !== 'if') continue;
        for (const [index, text] of statement.expressions.entries()) {
            if (index > branch) break;
            const test = context.predicates.get(text);
            if (typeof test === 'boolean') {
                if (test !== (index === branch)) return false;
            } else if (Array.isArray(test) && index === branch) guard.changed = test;
            else guard.condition = index === branch ? text : `NOT (${text})`;
        }
    }
    return guard;
}

// Only expand a counted loop over actual arguments. A user-supplied numeric
// upper bound cannot cause an unbounded number of query parses.
export function listLoopValues(
    guards: PlpgsqlQuery['guards'],
    context: QueryContext,
): { name: string; values: SqlCommand[] } | undefined {
    const loop = guards.findLast(
        ({ statement }) => statement.kind === 'foreach_a' || statement.kind === 'fori',
    )?.statement;
    const name = loop?.targets[0];
    if (loop === undefined || name === undefined) return undefined;
    const [start = '', end = '', step] = loop.expressions;
    if (loop.kind === 'foreach_a') {
        const values = context.values.get(start.trim().toLowerCase());
        return values !== undefined && values !== null && 'elements' in values ? { name, values:values.elements } : undefined;
    }
    const { trigger } = context.caller;
    if (trigger === undefined) return undefined;
    const from = context.bounds.get(start);
    const to = context.bounds.get(end);
    const by = step === undefined ? 1 : context.bounds.get(step);
    if (from === undefined || to === undefined || by === undefined || by <= 0 || from < 0 || to > trigger.args.length)
        return undefined;
    const values: SqlCommand[] = [];
    for (let index = from; index <= to; index += by) values.push({ text: String(index), origin: () => trigger.origin });
    return { name, values };
}
