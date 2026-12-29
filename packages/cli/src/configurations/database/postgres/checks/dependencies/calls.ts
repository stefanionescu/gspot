import type { Node, FuncCall } from '@pgsql/types';
import type { SqlStatement } from '#cli/types/parsers/sql.ts';
import { listNodeFields } from '#cli/parsers/code/sql/statements.ts';
import { IMPLICIT_CASTS, BUILT_IN_SIGNATURES } from '#cli/config/configurations/postgres/builtins.ts';

import {
    getSqlName,
    getTypeName,
    listVisibleNames,
} from '#cli/configurations/database/postgres/checks/schema/names.ts';
import type {
    SqlMatch,
    SqlLookup,
    SqlArgument,
    QueryContext,
    SqlParameter,
    DependencyState,
} from '#cli/types/configurations/postgres/dependencies.ts';

function scoreArgument(type: string, expected: string): number | undefined {
    if (type === expected) return 0;
    if (type === 'literal') return expected === 'text' ? 1 : 2;
    if (type === '?' || type === 'null') return 2;
    if (expected === '*' || expected.startsWith('any')) return 3;
    if (expected === '*range' && type.endsWith('range')) return 3;
    if (IMPLICIT_CASTS[type]?.includes(expected) === true) return 1;
    return undefined;
}

export function listParameters(statement: SqlStatement<'CreateFunctionStmt'>): SqlParameter[] {
    const parameters = listNodeFields(statement.fields.parameters, 'FunctionParameter');
    return parameters
        .filter(({ mode }) => mode !== 'FUNC_PARAM_OUT' && mode !== 'FUNC_PARAM_TABLE')
        .map(({ name, mode, argType, defexpr }) => ({
            name,
            type: getTypeName(argType),
            optional: defexpr !== undefined,
            variadic: mode === 'FUNC_PARAM_VARIADIC',
        }));
}

// A cast names an exact argument type. A string literal may still acquire a type,
// and an expression with no static type must not rule out an overload.
export function getArgumentType(node: Node | undefined, context: QueryContext): string {
    if (node === undefined) return '?';
    if ('TypeCast' in node) return getTypeName(node.TypeCast.typeName);
    if ('NamedArgExpr' in node) return getArgumentType(node.NamedArgExpr.arg, context);
    if ('A_Const' in node) {
        const literal = node.A_Const;
        if (literal.ival !== undefined) return 'int4';
        if (literal.fval !== undefined) return 'numeric';
        if (literal.boolval !== undefined) return 'bool';
        if (literal.sval !== undefined) return 'literal';
        return 'null';
    }
    if ('ParamRef' in node) return context.variables.get(`$${String(node.ParamRef.number)}`) ?? '?';
    if ('ColumnRef' in node) {
        const key = getSqlName(node.ColumnRef.fields);
        return context.variables.get(key) ?? '?';
    }
    if ('A_ArrayExpr' in node) {
        const first = getArgumentType(node.A_ArrayExpr.elements?.[0], context);
        if (first === '?') return first;
        return first === 'literal' ? 'text[]' : `${first}[]`;
    }
    if ('FuncCall' in node) {
        const name = getSqlName(node.FuncCall.funcname);
        const declarations = listVisibleNames(name, context.search).flatMap(
            (key) => context.trace.state.declarations.get(key) ?? [],
        );
        const types = new Set(declarations.filter((each) => each.kind === 'function').map((each) => each.returns));
        if (types.size === 1) return types.values().next().value ?? '?';
    }
    return '?';
}

export function listCallArguments(call: FuncCall, context: QueryContext): SqlArgument[] {
    const args = call.args ?? [];
    return args.map((node, index) => ({
        name: 'NamedArgExpr' in node ? node.NamedArgExpr.name : undefined,
        type: getArgumentType(node, context),
        node,
        variadic: call.func_variadic === true && index === args.length - 1,
    }));
}

/**
Return input positions as well as the score. A dynamic query can take its SQL
from a named parameter supplied out of order.
*/
export function matchArguments(
    parameters: SqlParameter[],
    args: SqlArgument[],
    mode: 'call' | 'identity' = 'call',
): { score: number; indices: number[] } | undefined {
    if (mode === 'identity' && parameters.length !== args.length) return undefined;
    const indices: number[] = [];
    let score = 0;
    for (const [index, arg] of args.entries()) {
        const named = arg.name;
        const position =
            named === undefined
                ? Math.min(index, parameters.length - 1)
                : parameters.findIndex((parameter) => parameter.name === named);
        const parameter = parameters[position];
        if (parameter === undefined) return undefined;
        const isSpreads = parameter.variadic && mode === 'call' && arg.variadic !== true && named === undefined;
        if ((!isSpreads && indices.includes(position)) || (arg.variadic === true && !parameter.variadic))
            return undefined;
        const type = isSpreads ? parameter.type.replace('[]', '') : parameter.type;
        const rank = mode === 'identity' && arg.type !== type ? undefined : scoreArgument(arg.type, type);
        if (rank === undefined) return undefined;
        score += rank + (isSpreads ? 1 : 0);
        indices.push(position);
    }
    if (parameters.some((parameter, index) => !parameter.optional && !indices.includes(index))) return undefined;
    return { score, indices };
}

export function matchBuiltIn(name: string, args: SqlArgument[]): number | undefined {
    const signatures = BUILT_IN_SIGNATURES[name];
    if (signatures === undefined) return undefined;
    let best: number | undefined;
    for (const signature of signatures) {
        const types = signature === '' ? [] : signature.split(',');
        const isRest = types.at(-1) === '...';
        const count = types.length - Number(isRest);
        if (args.length < count || (!isRest && args.length > count)) continue;
        const ranks = args.map(({ type }, index) => (index >= count ? 3 : scoreArgument(type, types[index]!)));
        if (ranks.includes(undefined)) continue;
        const rank = ranks.reduce<number>((sum, score) => sum + (score ?? 0), 0);
        if (best === undefined || rank < best) best = rank;
    }
    return best;
}

export function findCalledRoutine(lookup: SqlLookup, state: DependencyState): SqlMatch {
    const { target, names } = lookup;
    let isWrong = false;
    let best = Infinity;
    let matches: SqlMatch[] = [];
    const seen = new Set<string>();
    for (const name of names) {
        const declarations = state.declarations.get(name) ?? [];
        for (const declaration of declarations) {
            if (declaration.kind !== 'function' && declaration.kind !== 'procedure') continue;
            isWrong = true;
            const signature = declaration.parameters.map(({ type }) => type).join(',');
            if (seen.has(signature)) continue;
            seen.add(signature);
            if (target.kind !== declaration.kind) continue;
            const rank =
                target.args === undefined
                    ? 0
                    : matchArguments(declaration.parameters, target.args, target.exact === true ? 'identity' : 'call')
                          ?.score;
            if (rank === undefined || rank > best) continue;
            if (rank < best) matches = [];
            matches.push({ status: 'found', declaration });
            best = rank;
        }
        if (!name.startsWith('pg_catalog.') || target.kind !== 'function') continue;
        const key = name.slice('pg_catalog.'.length);
        if (!Object.hasOwn(BUILT_IN_SIGNATURES, key)) continue;
        isWrong = true;
        const rank = matchBuiltIn(key, target.args ?? []);
        if (rank === undefined || rank >= best) continue;
        matches = [{ status: 'found' }];
        best = rank;
    }
    if (matches.length > 1)
        return { status: 'unclear', detail: 'Several overloads match. Test the call with explicit argument types.' };
    return matches[0] ?? { status: isWrong ? 'wrong' : 'missing' };
}
