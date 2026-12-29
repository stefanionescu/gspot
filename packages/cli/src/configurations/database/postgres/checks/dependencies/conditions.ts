import type { Node } from '@pgsql/types';
import { findValueAt } from '#cli/system/tables.ts';
import { getSqlValue, getArrayIndex } from '#cli/parsers/code/sql/values.ts';
import { walkSqlNodes, listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { SQL_WORD, SQL_GUARD_WORDS } from '#cli/config/configurations/postgres/dependencies.ts';

import type {
    WriteGuard,
    RowTrigger,
    GuardResult,
    QueryContext,
} from '#cli/types/configurations/postgres/dependencies.ts';
import type {
    SqlScalar,
    SqlCommand,
    PlpgsqlQuery,
    SqlStatement,
    SqlNodeFields,
    PlpgsqlStatement,
} from '#cli/types/parsers/sql.ts';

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

function getComparison(node: Node | undefined, firstAlias: string, secondAlias: string): string[] | undefined {
    if (node === undefined || !('A_Expr' in node)) return undefined;
    const first = listRowColumns(node.A_Expr.lexpr, firstAlias);
    const second = listRowColumns(node.A_Expr.rexpr, secondAlias);
    if (first.length === 0 || first.length !== second.length) return undefined;
    return first.every((column, index) => second[index] === column) ? first : undefined;
}

function getTransition(node: Node | undefined, trigger: RowTrigger) {
    if (node === undefined || !('RangeVar' in node)) return undefined;
    const { schemaname, relname, alias } = node.RangeVar;
    if (schemaname !== undefined || relname === undefined || !trigger.transitions.has(relname)) return undefined;
    return { name: relname, alias: alias?.aliasname ?? relname };
}

function getTransitionSelect(expression: Node) {
    if (!('SubLink' in expression) || expression.SubLink.subLinkType !== 'ARRAY_SUBLINK') return undefined;
    const select = expression.SubLink.subselect;
    if (select === undefined || !('SelectStmt' in select)) return undefined;
    return select.SelectStmt;
}

function getTransitionJoin(select: SqlNodeFields['SelectStmt']) {
    const { fromClause = [], whereClause } = select;
    const [join] = listNodeFields(fromClause, 'JoinExpr');
    if (fromClause.length !== 1 || join?.jointype !== 'JOIN_INNER') return undefined;
    return { join, whereClause };
}

function listComparedColumns(node: Node | undefined, left: string, right: string) {
    const forward = getComparison(node, left, right);
    if (forward !== undefined) return forward;
    return getComparison(node, right, left);
}

// An empty array stops the next write only if both transition tables are joined
// on the same keys and every selected pair has at least one changed field.
function listTransitionChanges(expression: Node, trigger: RowTrigger): string[] | undefined {
    const select = getTransitionSelect(expression);
    if (select === undefined) return undefined;
    const query = getTransitionJoin(select);
    if (query === undefined) return undefined;
    const { join, whereClause } = query;
    if (findValueAt(join.quals, ['A_Expr', 'name', 0, 'String', 'sval']) !== '=') return undefined;
    if (findValueAt(whereClause, ['A_Expr', 'kind']) !== 'AEXPR_DISTINCT') return undefined;
    return getTransitionColumns(trigger, join, whereClause);
}

function getTransitionColumns(
    trigger: RowTrigger,
    join: SqlNodeFields['JoinExpr'],
    whereClause: Node | undefined,
): string[] | undefined {
    const left = getTransition(join.larg, trigger);
    const right = getTransition(join.rarg, trigger);
    if (left === undefined || right === undefined || left.name === right.name) return undefined;
    const key = listComparedColumns(join.quals, left.alias, right.alias);
    const changes = listComparedColumns(whereClause, left.alias, right.alias);
    if (key === undefined || changes === undefined) return undefined;
    return [...key, ...changes];
}

function evaluateBoolean(node: SqlNodeFields['BoolExpr'], context: QueryContext): GuardResult | undefined {
    const { args = [], boolop } = node;
    const tests = args.map((argument) => evaluateGuard(argument, context)?.value);
    if (boolop === 'NOT_EXPR') return tests[0] === undefined ? undefined : { value: !tests[0] };
    const isDecisive = boolop === 'OR_EXPR';
    if (tests.includes(isDecisive)) return { value: isDecisive };
    if (tests.includes(undefined)) return undefined;
    return { value: !isDecisive };
}

function evaluateComparison(expression: SqlNodeFields['A_Expr'], context: QueryContext): GuardResult | undefined {
    const { lexpr, rexpr, name, kind } = expression;
    const operator = findValueAt(name, [0, 'String', 'sval']);
    if (kind === 'AEXPR_IN') return evaluateMembership(lexpr, rexpr, operator, context);
    if (kind !== 'AEXPR_OP') return undefined;
    if (operator === '~*') return matchWords(lexpr, rexpr, context);
    if (operator !== '<>' && operator !== '=') return undefined;
    return compareValues(context, operator, lexpr, rexpr);
}

function evaluateMembership(
    left: Node | undefined,
    right: Node | undefined,
    operator: unknown,
    context: QueryContext,
): GuardResult | undefined {
    if (right === undefined || !('List' in right)) return undefined;
    const value = getSqlValue(left, context.source, context.values);
    if (value === undefined) return undefined;
    const options = right.List.items?.map((node) => getSqlValue(node, context.source, context.values)?.text);
    if (options === undefined || options.includes(undefined)) return undefined;
    return { value: options.includes(value.text) === (operator === '=') };
}

// Inspect literal word tests without compiling a regular expression from the user's repository.
function matchWords(left: Node | undefined, right: Node | undefined, context: QueryContext): GuardResult | undefined {
    const text = getSqlValue(left, context.source, context.values)?.text;
    const pattern = getSqlValue(right, context.source, context.values)?.text;
    if (text === undefined || pattern === undefined) return undefined;
    const words = SQL_GUARD_WORDS.exec(pattern)?.groups;
    if (words === undefined) return undefined;
    return { value: hasMatchingWord(text, words) };
}

function hasMatchingWord(text: string, words: Record<string, string>): boolean {
    const choices = new Set((words['choices'] ?? words['word'] ?? '').toLowerCase().split('|'));
    const input = text.trimStart().toLowerCase();
    for (const match of input.matchAll(SQL_WORD)) {
        if (words['start'] !== String.raw`\m`) return match.index === 0 && choices.has(match[0]);
        if (choices.has(match[0])) return true;
    }
    return false;
}

function compareValues(
    context: QueryContext,
    operator: string,
    lexpr: Node | undefined,
    rexpr: Node | undefined,
): GuardResult | undefined {
    const right = getSqlValue(rexpr, context.source, context.values)?.text;
    if (right === undefined) return undefined;
    if (right === '{}' && operator === '<>') {
        const [key = ''] = listColumnNames(lexpr);
        const changed = context.transitions.get(key);
        if (changed !== undefined) return { changed };
    }
    const value = getSqlValue(lexpr, context.source, context.values);
    if (value === undefined) return undefined;
    return { value: (value.text === right) === (operator === '=') };
}

function evaluateGuard(node: Node, context: QueryContext): GuardResult | undefined {
    if ('BoolExpr' in node) return evaluateBoolean(node.BoolExpr, context);
    if ('A_Const' in node && node.A_Const.boolval !== undefined)
        return { value: node.A_Const.boolval.boolval === true };
    if ('A_Expr' in node) return evaluateComparison(node.A_Expr, context);
    return undefined;
}

function recordChanges(context: QueryContext, expression: Node, target: string): void {
    const { trigger } = context.caller;
    if (trigger === undefined) return;
    const changes = listTransitionChanges(expression, trigger);
    if (changes === undefined) context.transitions.delete(target);
    else context.transitions.set(target, changes);
}

function applyBranch(context: QueryContext, guard: WriteGuard, expressions: string[], branch: number): boolean {
    const tests = expressions.slice(0, branch + 1);
    for (const [index, text] of tests.entries()) {
        const test = context.predicates.get(text);
        const isSelected = index === branch;
        if (test?.value !== undefined) {
            if (test.value !== isSelected) return false;
        } else if (test !== undefined && isSelected) guard.changed = test.changed;
        else guard.condition = isSelected ? text : `NOT (${text})`;
    }
    return true;
}

function hasEarlyReturn(context: QueryContext, statement: PlpgsqlStatement): boolean {
    for (const [index, block] of statement.blocks.entries()) {
        const expression = statement.expressions[index];
        const selected = expression === undefined ? true : context.predicates.get(expression)?.value;
        if (selected === undefined) return false;
        if (selected) return block.at(-1)?.kind === 'return';
    }
    return false;
}

function listLoopIndices(context: QueryContext, expressions: string[]): SqlCommand[] | undefined {
    const { trigger } = context.caller;
    if (trigger === undefined) return undefined;
    const range = getLoopRange(context, expressions);
    if (range === undefined) return undefined;
    const { from, to, by } = range;
    if (by <= 0 || from < 0 || to > trigger.arguments.length) return undefined;
    const values: SqlCommand[] = [];
    for (let index = from; index <= to; index += by) values.push({ text: String(index), origin: () => trigger.origin });
    return values;
}

function getLoopRange(context: QueryContext, expressions: string[]) {
    const [start = '', end = '', step] = expressions;
    const from = context.bounds.get(start);
    const to = context.bounds.get(end);
    const by = step === undefined ? 1 : context.bounds.get(step);
    if (from === undefined || to === undefined || by === undefined) return undefined;
    return { from, to, by };
}

function getLoopArray(context: QueryContext, expressions: string[]): SqlScalar[] | undefined {
    const [name = ''] = expressions;
    const values = context.values.get(name.trim().toLowerCase());
    if (values === undefined || values === null || !('elements' in values)) return undefined;
    return values.elements;
}

function listInactiveOperands(node: SqlNodeFields['BoolExpr'], context: QueryContext): Node[] {
    const { args = [], boolop } = node;
    const isDecisive = boolop === 'OR_EXPR';
    const index = args.findIndex((argument) => evaluateGuard(argument, context)?.value === isDecisive);
    return index === -1 ? [] : args.slice(index + 1);
}

function isConditionSkipped(query: PlpgsqlQuery, context: QueryContext): boolean {
    const { statement: owner, source } = query;
    if (owner?.kind === 'if') {
        const previous = owner.expressions.slice(0, owner.expressions.indexOf(source.text));
        return previous.some((text) => context.predicates.get(text)?.value === true);
    }
    return false;
}

export function listColumnNames(node: Node | undefined): string[] {
    if (node === undefined || !('ColumnRef' in node)) return [];
    return listNodeFields(node.ColumnRef.fields, 'String').map((field) => field.sval ?? '');
}

// A fixed event can decide one operand even when another operand depends on a row.
export function listInactiveFields(statement: SqlStatement, context: QueryContext): Set<number> {
    const locations = new Set<number>();
    if (context.caller.trigger === undefined) return locations;
    for (const [kind, fields] of walkSqlNodes(statement.fields)) {
        if (kind !== 'BoolExpr') continue;
        const rest = listInactiveOperands(fields, context);
        for (const [, field] of walkSqlNodes(rest)) {
            const location = field['location'];
            if (typeof location === 'number') locations.add(location);
        }
    }
    return locations;
}

export function recordCondition(context: QueryContext, expression: Node, query: PlpgsqlQuery): void {
    const { source, statement, target } = query;
    if (target !== undefined) recordChanges(context, expression, target);
    if (statement?.kind === 'fori') {
        const index = getArrayIndex(expression, context.values);
        if (index !== undefined) context.bounds.set(source.text, index);
    }
    if (statement?.kind !== 'if') return;
    const value = evaluateGuard(expression, context);
    if (value === undefined) context.predicates.delete(source.text);
    else context.predicates.set(source.text, value);
}

export function getBranch(query: PlpgsqlQuery | undefined, context: QueryContext): WriteGuard | undefined {
    if (query === undefined) return {};
    if (isConditionSkipped(query, context)) return undefined;
    const { guards } = query;
    const guard: WriteGuard = {};
    for (const { statement, branch } of guards) {
        if (statement.kind !== 'if') continue;
        if (branch === 'after') {
            if (hasEarlyReturn(context, statement)) return undefined;
        } else if (!applyBranch(context, guard, statement.expressions, branch)) return undefined;
    }
    return guard;
}

// Only expand a counted loop over actual arguments. A user-supplied numeric
// upper bound cannot cause an unbounded number of query parses.
export function listLoopValues(
    guards: PlpgsqlQuery['guards'],
    context: QueryContext,
): { name: string; values: SqlScalar[] } | undefined {
    const loop = guards.findLast(({ statement }) => ['foreach_a', 'fori'].includes(statement.kind))?.statement;
    if (loop === undefined) return undefined;
    const name = loop.targets[0];
    if (name === undefined) return undefined;
    const values =
        loop.kind === 'foreach_a'
            ? getLoopArray(context, loop.expressions)
            : listLoopIndices(context, loop.expressions);
    return values === undefined ? undefined : { name, values };
}
