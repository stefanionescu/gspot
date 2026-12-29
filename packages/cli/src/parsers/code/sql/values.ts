import { findValueAt } from '#cli/system/tables.ts';
import { getBodySource } from '#cli/parsers/code/sql/bodies.ts';
import { listSqlTokens } from '#cli/parsers/code/sql/tokens.ts';
import type { Node, A_Expr, A_Const, FuncCall, A_Indirection } from '@pgsql/types';
import { SQL_ESCAPES, SQL_FORMAT_FIELD, SQL_QUOTE_FUNCTIONS } from '#cli/config/parsers/sql.ts';
import { walkSqlNodes, listNodeFields, listTextOffsets } from '#cli/parsers/code/sql/statements.ts';

import type {
    SqlFile,
    SqlValue,
    SqlScalar,
    SqlOrigin,
    CodeBlock,
    SqlSource,
    SqlValues,
    SqlCommand,
} from '#cli/types/parsers/sql.ts';

function joinSql(pieces: SqlCommand[]): SqlCommand {
    const last = pieces.at(-1);
    if (last === undefined) throw new Error('SQL text has no source.');
    const text = pieces.map((piece) => piece.text).join('');
    return {
        text,
        origin: (offset) => {
            let at = 0;
            for (const piece of pieces) {
                if (offset < at + piece.text.length) return piece.origin(offset - at);
                at += piece.text.length;
            }
            return last.origin(last.text.length);
        },
    };
}

function getLiteralStart(text: string, start: number): number {
    if (text[start] === '$') return text.indexOf('$', start + 1) + 1;
    return text.indexOf("'", start) + 1;
}

function quoteSql(value: SqlCommand, quote: string): SqlCommand {
    const positions = [0];
    let text = quote;
    for (let i = 0; i < value.text.length; i++) {
        const character = value.text.charAt(i);
        positions.push(i);
        if (character === quote) positions.push(i);
        text += character === quote ? quote + quote : character;
    }
    return { text: text + quote, origin: (index) => value.origin(positions[index] ?? value.text.length) };
}

function getFormatValue(
    value: SqlCommand | undefined,
    type: string | undefined,
    origin: SqlCommand['origin'],
): SqlCommand | undefined {
    if (value === undefined) {
        if (type === 'L') return { text: 'NULL', origin };
        return undefined;
    }
    if (type === 's') return value;
    return quoteSql(value, type === 'I' ? '"' : "'");
}

function formatSql(call: FuncCall, source: SqlSource, values: SqlValues): SqlCommand | undefined {
    const [pattern, ...args] = call.args ?? [];
    const template = getSqlValue(pattern, source, values);
    if (template === undefined) return undefined;
    const pieces: SqlCommand[] = [];
    let cursor = 0;
    let next = 0;
    for (const { index, groups, 0: fieldText } of template.text.matchAll(SQL_FORMAT_FIELD)) {
        pieces.push(sliceSql(template, cursor, index));
        cursor = index + fieldText.length;
        const field = sliceSql(template, index, index + 1);
        if (fieldText === '%%') {
            pieces.push(field);
            continue;
        }
        if (groups === undefined) return undefined;
        const { position, type } = groups;
        if (position !== undefined) next = Number(position) - 1;
        const value = getSqlValue(args[next++], source, values);
        const substitution = getFormatValue(value, type, field.origin);
        if (substitution === undefined) return undefined;
        pieces.push(substitution);
    }
    pieces.push(sliceSql(template, cursor));
    return joinSql(pieces);
}

function getBuiltinName(call: FuncCall): string | undefined {
    const [first, second, third] = listNodeFields(call.funcname, 'String').map(({ sval = '' }) => sval);
    if (third !== undefined) return undefined;
    if (second !== undefined && first !== 'pg_catalog') return undefined;
    return second ?? first;
}

function getFunctionValue(call: FuncCall, source: SqlSource, values: SqlValues): SqlCommand | undefined {
    const name = getBuiltinName(call);
    if (name === 'format') return formatSql(call, source, values);
    if (name === undefined || !SQL_QUOTE_FUNCTIONS.has(name)) return undefined;
    const { args = [] } = call;
    const value = getSqlValue(args[0], source, values);
    return getFormatValue(value, name === 'quote_ident' ? 'I' : 'L', () => source.origin(source.offset(call.location)));
}

function getEscapeLength(text: string, cursor: number): number {
    const escape = SQL_ESCAPES.exec(text.slice(cursor));
    if (escape === null) return String.raw`\n`.length;
    return escape[0].length;
}

function getVariableIndex(node: Node, values: SqlValues): number | undefined {
    const value = getVariableValue(node, values);
    if (value === undefined || value === null || !('text' in value)) return undefined;
    const index = Number(value.text);
    return Number.isSafeInteger(index) ? index : undefined;
}

function unwrapArgument(argument: Node | undefined): Node | undefined {
    let node = argument;
    while (node !== undefined) {
        if ('TypeCast' in node) node = node.TypeCast.arg;
        else if ('NamedArgExpr' in node) node = node.NamedArgExpr.arg;
        else return node;
    }
    return undefined;
}

function getVariableValue(node: Node, values: SqlValues): SqlValue | undefined {
    if ('ParamRef' in node) return values.get(`$${String(node.ParamRef.number)}`);
    if ('ColumnRef' in node) {
        const { fields } = node.ColumnRef;
        const names = listNodeFields(fields, 'String').map(({ sval }) => sval);
        if (names.length === 1) return values.get(names[0] ?? '');
        return values.get(JSON.stringify(names));
    }
    if (!('A_Indirection' in node)) return undefined;
    return getArrayElement(node.A_Indirection, values);
}

function getArrayElement(node: A_Indirection, values: SqlValues): SqlScalar | undefined {
    if (node.arg === undefined) return undefined;
    const array = getVariableValue(node.arg, values);
    if (array === undefined || array === null || !('elements' in array)) return undefined;
    const [subscript] = listNodeFields(node.indirection, 'A_Indices');
    const index = getArrayIndex(subscript?.uidx, values);
    if (index === undefined) return undefined;
    return array.elements[index - array.lower];
}

function getConstant(literal: A_Const, source: SqlSource): SqlCommand | undefined {
    const { sval, ival, location } = literal;
    const start = source.offset(location);
    if (sval !== undefined) return decodeSqlLiteral(source, start, sval.sval ?? '');
    if (ival !== undefined) return { text: String(ival.ival ?? 0), origin: () => source.origin(start) };
    return undefined;
}

function getExpressionValue(node: Node, source: SqlSource, values: SqlValues): SqlValue | undefined {
    if ('FuncCall' in node) return values.get(node.FuncCall) ?? getFunctionValue(node.FuncCall, source, values);
    if ('A_Const' in node) return getConstant(node.A_Const, source);
    if (!('A_Expr' in node)) return getVariableValue(node, values);
    const { name, lexpr, rexpr } = node.A_Expr;
    if (findValueAt(name, [0, 'String', 'sval']) !== '||') return undefined;
    const left = getSqlValue(lexpr, source, values);
    const right = getSqlValue(rexpr, source, values);
    if (left === undefined || right === undefined) return undefined;
    return joinSql([left, right]);
}

function getIndexSum({ lexpr, rexpr, name }: A_Expr, values: SqlValues): number | undefined {
    const left = getArrayIndex(lexpr, values);
    const right = getArrayIndex(rexpr, values);
    if (left === undefined || right === undefined) return undefined;
    const operator = findValueAt(name, [0, 'String', 'sval']);
    if (operator === '+') return left + right;
    if (operator === '-') return left - right;
    return undefined;
}

function sliceSql(command: SqlCommand, start: number, end?: number): SqlCommand {
    const text = command.text.slice(start, end);
    return { text, origin: (at) => command.origin(start + at) };
}

/**
Parse locations count bytes of the text after psql commands are masked. All offsets
passed to origin count characters of the input before masking.
*/
export function mapSqlSource(command: SqlCommand, parsed: Pick<SqlFile, 'source' | 'statements'>): SqlSource {
    if (Buffer.byteLength(parsed.source) === parsed.source.length)
        return { ...command, offset: (location = 0) => location };
    const bytes = new Set<number>();
    for (const { fields } of parsed.statements) {
        const nodes = walkSqlNodes({ fields });
        for (const [, node] of nodes) {
            const location = node['location'];
            if (typeof location === 'number' && location >= 0) bytes.add(location);
        }
    }
    const locations = [...bytes];
    const offsets = listTextOffsets(parsed.source, locations);
    const positions = new Map(locations.map((at, index) => [at, offsets[index]]));
    return { ...command, offset: (location) => (location === undefined ? 0 : (positions.get(location) ?? 0)) };
}

/**
Use the parser's decoded value. Record the source character of each decoded character
when a quoted literal contains doubled quotes or a backslash escape.
*/
export function decodeSqlLiteral(command: SqlCommand, start: number, text: string): SqlCommand {
    const from = getLiteralStart(command.text, start);
    if (command.text.slice(from, from + text.length) === text) return sliceSql(command, from, from + text.length);
    const offsets: number[] = [];
    const isEscaped = command.text[start]?.toLowerCase() === 'e';
    let cursor = from;
    for (const character of text) {
        for (let index = 0; index < character.length; index++) offsets.push(cursor + index);
        if (command.text.startsWith("''", cursor)) cursor += "''".length;
        else if (isEscaped && command.text[cursor] === '\\') {
            cursor += getEscapeLength(command.text, cursor);
        } else cursor += character.length;
    }
    return { text, origin: (at) => command.origin(offsets[at] ?? cursor) };
}

export function findSqlBody(source: SqlSource, statement: CodeBlock): SqlCommand | undefined {
    const value = getBodySource(statement);
    if (value === undefined) return undefined;
    const options = statement.kind === 'DoStmt' ? statement.fields.args : statement.fields.options;
    const option = listNodeFields(options, 'DefElem').find(({ defname }) => defname === 'as');
    const start = source.offset(option?.location);
    const tokens = listSqlTokens(source.text.slice(start, statement.end));
    for (const token of tokens) {
        if (token.kind === 'dollar' || token.kind === 'other')
            return decodeSqlLiteral(source, start + token.start, value);
    }
    return undefined;
}

export function getArrayIndex(node: Node | undefined, values: SqlValues): number | undefined {
    if (node === undefined) return undefined;
    if ('A_Const' in node && node.A_Const.ival !== undefined) return node.A_Const.ival.ival ?? 0;
    if ('A_Expr' in node) return getIndexSum(node.A_Expr, values);
    return getVariableIndex(node, values);
}

/**
Read constants only where SQL executes them. An unknown identifier stops expansion.
An unknown literal in format can still stand for data without hiding the target.
*/
export function getSqlValue(node: Node | undefined, source: SqlSource, values: SqlValues): SqlCommand | undefined {
    const value = getSqlArgument(node, source, values);
    if (value === undefined || value === null || !('text' in value)) return undefined;
    return value;
}

export function getSqlArgument(argument: Node | undefined, source: SqlSource, values: SqlValues): SqlValue | undefined {
    const node = unwrapArgument(argument);
    if (node === undefined) return undefined;
    if ('A_Const' in node && node.A_Const.isnull === true) return null;
    if (!('A_ArrayExpr' in node)) return getExpressionValue(node, source, values);
    const entries = node.A_ArrayExpr.elements ?? [];
    const elements = entries.map(
        (entry) => getSqlValue(entry, source, values) ?? { unknown: getExpressionOrigin(entry, source) },
    );
    return { elements, lower: 1 };
}

export function getExpressionOrigin(expression: Node | undefined, source: SqlSource): SqlOrigin {
    for (const [, fields] of walkSqlNodes(expression)) {
        const location = fields['location'];
        if (typeof location === 'number' && location >= 0) return source.origin(source.offset(location));
    }
    return source.origin(0);
}

// A single %s can wrap an executable argument in a larger command.
export function getCommandParameter(expression: Node | undefined): string | undefined {
    if (expression === undefined || !('FuncCall' in expression)) return undefined;
    const call = expression.FuncCall;
    if (getBuiltinName(call) !== 'format') return undefined;
    const text = findValueAt(call, ['args', 0, 'A_Const', 'sval', 'sval']);
    if (typeof text !== 'string' || text.match(SQL_FORMAT_FIELD)?.join('') !== '%s') return undefined;
    const name = findValueAt(call, ['args', 1, 'ColumnRef', 'fields', 0, 'String', 'sval']);
    return typeof name === 'string' ? name : undefined;
}

export function findUnknownValue(expression: Node | undefined, values: SqlValues): SqlOrigin | undefined {
    for (const [kind, fields] of walkSqlNodes(expression)) {
        if (kind !== 'ColumnRef' && kind !== 'ParamRef') continue;
        const node = kind === 'ColumnRef' ? { ColumnRef: fields } : { ParamRef: fields };
        const value = getVariableValue(node, values);
        if (value !== undefined && value !== null && 'unknown' in value) return value.unknown;
    }
    return undefined;
}
