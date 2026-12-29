import type { Node, FuncCall } from '@pgsql/types';
import { walkSqlNodes } from '#cli/parsers/code/sql/statements.ts';
import type { SqlValue, SqlNodeFields } from '#cli/types/parsers/sql.ts';
import { BUILT_IN_TYPES } from '#cli/config/configurations/postgres/schema.ts';
import { ARGUMENT_COST } from '#cli/config/configurations/postgres/dependencies.ts';
import { getSqlArgument, getExpressionOrigin } from '#cli/parsers/code/sql/values.ts';
import { IMPLICIT_CASTS, BUILT_IN_SIGNATURES } from '#cli/config/configurations/postgres/builtins.ts';

import {
    getSqlName,
    getTypeName,
    listVisibleNames,
    isCompatibleKind,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type {
    SqlMatch,
    SqlTarget,
    SqlLookup,
    SqlArgument,
    QueryContext,
    SqlParameter,
    ScoredRoutine,
    SqlDeclaration,
    DependencyState,
} from '#cli/types/configurations/postgres/dependencies.ts';

function scoreArgument(type: string, expected: string): number | undefined {
    if (expected === '?') return ARGUMENT_COST.unknown;
    if (type === expected) return ARGUMENT_COST.exact;
    if (type === 'literal') return expected === 'text' ? ARGUMENT_COST.implicit : ARGUMENT_COST.unknown;
    if (['?', 'null'].includes(type)) return ARGUMENT_COST.unknown;
    if (isPolymorphicMatch(type, expected)) return ARGUMENT_COST.polymorphic;
    return canCast(type, expected) ? ARGUMENT_COST.implicit : undefined;
}

function canCast(type: string, expected: string): boolean {
    const isArray = type.endsWith('[]') && expected.endsWith('[]');
    const casts = IMPLICIT_CASTS[isArray ? type.slice(0, -'[]'.length) : type];
    return casts?.includes(isArray ? expected.slice(0, -'[]'.length) : expected) === true;
}

function isPolymorphicMatch(type: string, expected: string): boolean {
    if (expected === '*' || expected === '...') return true;
    if (expected === '*range') return type.endsWith('range');
    return expected.startsWith('any') && BUILT_IN_TYPES.has(expected);
}

function getConstantType(literal: SqlNodeFields['A_Const']): string {
    if (literal.ival !== undefined) return 'int4';
    if (literal.fval !== undefined) return 'numeric';
    if (literal.boolval !== undefined) return 'bool';
    if (literal.sval !== undefined) return 'literal';
    return 'null';
}

function getReturnType(call: FuncCall, context: QueryContext): string {
    const name = getSqlName(call.funcname);
    const declarations = listVisibleNames(name, context.search, 'function').flatMap(
        (key) => context.trace.state.declarations.get(key) ?? [],
    );
    const types = new Set(declarations.filter((each) => each.kind === 'function').map((each) => each.returns));
    if (types.size !== 1) return '?';
    const type = types.values().next().value ?? '?';
    return type.startsWith('any') && BUILT_IN_TYPES.has(type) ? '?' : type;
}

function getExpressionType(node: Node, context: QueryContext): string {
    if ('ParamRef' in node) return context.variables.get(`$${String(node.ParamRef.number)}`) ?? '?';
    if ('ColumnRef' in node) return context.variables.get(getSqlName(node.ColumnRef.fields)) ?? '?';
    if ('FuncCall' in node) return getReturnType(node.FuncCall, context);
    return '?';
}

function getInputPosition(parameters: SqlParameter[], index: number, argument: SqlArgument): number {
    const { name } = argument;
    if (name === undefined) return Math.min(index, parameters.length - 1);
    return parameters.findIndex((parameter) => parameter.name === name);
}

function matchIdentity(parameters: SqlParameter[], callArguments: SqlArgument[]) {
    if (parameters.length !== callArguments.length) return undefined;
    let score: number = ARGUMENT_COST.exact;
    for (const [index, { type }] of parameters.entries()) {
        const input = callArguments[index]?.type;
        if (type === '?' || input === '?') score = ARGUMENT_COST.unknown;
        else if (type !== input) return undefined;
    }
    return score;
}

function scoreInput(parameter: SqlParameter, argument: SqlArgument, use: 'first' | 'repeated'): number | undefined {
    if (argument.variadic === true && !parameter.variadic) return undefined;
    if (parameter.variadic && argument.variadic !== true && argument.name === undefined)
        return scoreVariadic(parameter, argument);
    if (use === 'repeated') return undefined;
    return scoreArgument(argument.type, parameter.type);
}

function scoreVariadic(parameter: SqlParameter, argument: SqlArgument): number | undefined {
    const element = parameter.type.replace('[]', '');
    const cost = scoreArgument(argument.type, element);
    if (cost === undefined) return undefined;
    return cost + ARGUMENT_COST.variadic;
}

function scoreBuiltIn(types: string[], callArguments: SqlArgument[], mode: 'identity' | 'call'): number {
    const hasRest = types.at(-1) === '...';
    const count = types.length - Number(hasRest);
    if (hasRest ? callArguments.length < count : callArguments.length !== count) return Infinity;
    let score = 0;
    for (const [index, argument] of callArguments.entries()) {
        const type = types[index] ?? '...';
        const cost = scoreArgument(argument.type, type);
        if (cost === undefined || (mode === 'identity' && cost === ARGUMENT_COST.implicit)) return Infinity;
        score += cost;
    }
    return score;
}

function scoreRoutine(declaration: SqlDeclaration, target: SqlTarget): number {
    if (!isCompatibleKind(declaration.kind, target.kind)) return Infinity;
    if (target.arguments === undefined) return ARGUMENT_COST.exact;
    const mode = target.exact === true ? 'identity' : 'call';
    return scoreArguments(declaration.parameters, target.arguments, mode) ?? Infinity;
}

function listOverloads(lookup: SqlLookup, state: DependencyState) {
    const { target, names } = lookup;
    const overloads = new Map<string, ScoredRoutine>();
    for (const name of names) {
        const declarations = state.declarations.get(name) ?? [];
        for (const declaration of declarations) {
            if (!['function', 'procedure'].includes(declaration.kind)) continue;
            const signature = declaration.parameters.map(({ type }) => type).join(',');
            if (overloads.has(signature)) continue;
            overloads.set(signature, { declaration, score: scoreRoutine(declaration, target) });
        }
        if (!name.startsWith('pg_catalog.') || !isCompatibleKind('function', target.kind)) continue;
        addBuiltIns(overloads, name.slice('pg_catalog.'.length), target);
    }
    return overloads;
}

function selectOverload(viable: ScoredRoutine[], target: SqlTarget): SqlMatch {
    const best = Math.min(...viable.map(({ score }) => score));
    const matches = viable.filter(({ score }) => score === best);
    const declaration = matches.find((match) => match.declaration !== undefined)?.declaration;
    if (declaration === undefined) return { status: 'found' };
    if (matches.length > 1)
        return { status: 'unclear', detail: 'Several overloads match. Test the call with explicit argument types.' };
    if (
        declaration.parameters.some(({ type }) => type === '?') ||
        (target.exact === true && target.arguments?.some(({ type }) => type === '?') === true)
    )
        return { status: 'unclear', detail: 'Check the column types in the routine signature.' };
    return { status: 'found', declaration };
}

function addBuiltIns(overloads: Map<string, ScoredRoutine>, key: string, target: SqlTarget): void {
    const signatures = BUILT_IN_SIGNATURES[key] ?? [];
    const mode = target.exact === true ? 'identity' : 'call';
    for (const signature of signatures) {
        if (overloads.has(signature)) continue;
        const types = signature === '' ? [] : signature.split(',');
        const score =
            target.arguments === undefined ? ARGUMENT_COST.exact : scoreBuiltIn(types, target.arguments, mode);
        overloads.set(signature, { score });
    }
}

function getArrayType(elements: Node[], context: QueryContext): string {
    const types = new Set(elements.map((element) => getArgumentType(element, context)));
    types.delete('null');
    types.delete('literal');
    if (types.size === 0) return 'text[]';
    if (types.size > 1 || types.has('?')) return '?';
    return `${String(types.values().next().value)}[]`;
}

// Only a single text expression can stand for a routine's result without running SQL.
function getReturnedText(context: QueryContext, call: FuncCall): SqlValue | undefined {
    const { trace, source, search } = context;
    const name = getSqlName(call.funcname);
    const names = listVisibleNames(name, search, 'function');
    if (!names.some((key) => trace.state.declarations.has(key))) return undefined;
    const callArguments = listCallArguments(call, context);
    const lookup: SqlLookup = {
        names,
        target: { kind: 'function', name, arguments: callArguments },
        origin: source.origin(source.offset(call.location)),
    };
    const { declaration } = matchRoutineCall(lookup, trace.state);
    if (declaration === undefined || trace.running.has(declaration.id)) return undefined;
    const result = declaration.body?.result;
    if (result === undefined) return undefined;
    trace.running.add(declaration.id);
    try {
        const values = getArgumentValues(context, declaration.parameters, callArguments);
        const path = declaration.search === undefined ? search : declaration.search;
        return getArgumentValue({ ...context, values, search: path, source: result.source }, result.expression);
    } finally {
        trace.running.delete(declaration.id);
    }
}

function getCallResults(context: QueryContext, node: Node | undefined) {
    const values = new Map<SqlNodeFields['FuncCall'] | string, SqlValue>(context.values);
    const calls = walkSqlNodes(node)
        .filter(([kind]) => kind === 'FuncCall')
        .toArray();
    const nested = calls.toReversed();
    for (const [, call] of nested) {
        const result = getReturnedText({ ...context, values }, call);
        if (result !== undefined) values.set(call, result);
    }
    return values;
}

function hasUnknownElement(value: SqlValue): boolean {
    if (value === null) return false;
    if (!('elements' in value)) return false;
    return value.elements.some((element) => 'unknown' in element);
}

export function getArgumentValue(context: QueryContext, node: Node | undefined): SqlValue {
    const value = getSqlArgument(node, context.source, context.values);
    if (value !== undefined && !hasUnknownElement(value)) return value;
    const results = getCallResults(context, node);
    const result = getSqlArgument(node, context.source, results);
    if (result !== undefined) return result;
    return { unknown: getExpressionOrigin(node, context.source) };
}

export function getArgumentValues(
    context: QueryContext,
    parameters: SqlParameter[],
    callArguments: SqlArgument[],
): Map<string, SqlValue> {
    const values = new Map<string, SqlValue>();
    for (const [index, argument] of callArguments.entries()) {
        const position = getInputPosition(parameters, index, argument);
        const value = getArgumentValue(context, argument.node);
        const name = parameters[position]?.name;
        values.set(`$${String(position + 1)}`, value);
        if (name !== undefined) values.set(name, value);
    }
    return values;
}

// A cast names an exact argument type. A string literal may still acquire a type,
// and an expression with no static type must not rule out an overload.
export function getArgumentType(node: Node | undefined, context: QueryContext): string {
    if (node === undefined) return '?';
    if ('TypeCast' in node) return getTypeName(node.TypeCast.typeName);
    if ('A_Const' in node) return getConstantType(node.A_Const);
    if (!('A_ArrayExpr' in node)) return getExpressionType(node, context);
    return getArrayType(node.A_ArrayExpr.elements ?? [], context);
}

export function listCallArguments(call: FuncCall, context: QueryContext): SqlArgument[] {
    const callArguments = call.args ?? [];
    return callArguments.map((node, index) => ({
        name: 'NamedArgExpr' in node ? node.NamedArgExpr.name : undefined,
        type: getArgumentType('NamedArgExpr' in node ? node.NamedArgExpr.arg : node, context),
        node,
        variadic: call.func_variadic === true && index === callArguments.length - 1,
    }));
}

export function scoreArguments(
    parameters: SqlParameter[],
    callArguments: SqlArgument[],
    mode: 'call' | 'identity',
): number | undefined {
    if (mode === 'identity') return matchIdentity(parameters, callArguments);
    const indices: number[] = [];
    let score = 0;
    for (const [index, argument] of callArguments.entries()) {
        const position = getInputPosition(parameters, index, argument);
        const parameter = parameters[position];
        if (parameter === undefined) return undefined;
        const rank = scoreInput(parameter, argument, indices.includes(position) ? 'repeated' : 'first');
        if (rank === undefined) return undefined;
        indices.push(position);
        score += rank;
    }
    if (parameters.some((parameter, index) => !parameter.optional && !indices.includes(index))) return undefined;
    return score;
}

export function matchRoutineCall(lookup: SqlLookup, state: DependencyState): SqlMatch {
    const overloads = listOverloads(lookup, state);
    if (overloads.size === 0) return { status: 'missing' };
    const viable = overloads
        .values()
        .filter(({ score }) => Number.isFinite(score))
        .toArray();
    if (viable.length === 0) return { status: 'wrong' };
    return selectOverload(viable, lookup.target);
}
