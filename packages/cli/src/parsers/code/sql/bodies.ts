import { decodeSqlLiteral } from '#cli/parsers/code/sql/values.ts';
import { BODY_RETURN, ATOMIC_FRAME } from '#cli/config/parsers/sql.ts';
import { listSqlTokens, maskSqlTokens } from '#cli/parsers/code/sql/tokens.ts';
import { walkSqlNodes, listNodeFields, listTextOffsets } from '#cli/parsers/code/sql/statements.ts';
import type { SqlText, CodeBlock, SqlSource, SqlCommand, SqlStatement, StandardBody } from '#cli/types/parsers/sql.ts';

/**
PostgreSQL stores a function body in a list and a DO body as a single string.
Keep the byte offset of AS so the caller can map the decoded text to the file.
*/
function findBodyLiteral(statement: CodeBlock) {
    const options = statement.kind === 'DoStmt' ? statement.fields.args : statement.fields.options;
    const option = listNodeFields(options, 'DefElem').find(({ defname }) => defname === 'as');
    if (option?.arg === undefined) return undefined;
    const { arg: body, location } = option;
    const [listed] = listNodeFields('List' in body ? body.List.items : undefined, 'String');
    const text = 'String' in body ? body.String.sval : listed?.sval;
    return text === undefined ? undefined : { text, location };
}

/**
The tree locates expressions in bytes but leaves out the opening keyword. Search backwards from the first
expression, or from the end of an empty block. Only the final END closes the block, as a CASE has its own END.
*/
export function findStandardBody(
    file: { text: string; source: string },
    statement: SqlStatement<'CreateFunctionStmt'>,
): StandardBody | undefined {
    const { sql_body: body } = statement.fields;
    if (body === undefined) return undefined;
    const text = file.text.slice(statement.start, statement.end);
    const masked = maskSqlTokens(text);
    const first = walkSqlNodes(body).reduce((at, [, node]) => {
        const location = node['location'];
        return typeof location === 'number' && location >= 0 ? Math.min(at, location) : at;
    }, Infinity);
    const [offset] = listTextOffsets(file.source, [first]);
    const isAtomic = 'List' in body;
    const words = masked.matchAll(isAtomic ? ATOMIC_FRAME : BODY_RETURN).toArray();
    const opening = words.findLast(
        (word) => word.index <= (offset ?? statement.end) - statement.start && word[0].toUpperCase() !== 'END',
    );
    if (opening === undefined) throw new Error('Missing SQL body opener.');
    const start = opening.index;
    if (!isAtomic) return { opener: start, start: statement.start + start, text: text.slice(start), statements: 1 };
    const statements = listNodeFields(body.List.items, 'List').reduce(
        (sum, list) => sum + (list.items?.length ?? 0),
        0,
    );
    const inside = start + opening[0].length;
    return {
        opener: start,
        start: statement.start + inside,
        text: text.slice(inside, words.at(-1)?.index),
        statements,
    };
}

/**
Get the language of a function or of a DO block. A DO block without one is PL/pgSQL.
*/
export function getFunctionLanguage(statement: CodeBlock): string | undefined {
    const argument = listNodeFields(
        statement.kind === 'DoStmt' ? statement.fields.args : statement.fields.options,
        'DefElem',
    ).find(({ defname }) => defname === 'language')?.arg;
    const language = argument !== undefined && 'String' in argument ? argument.String.sval?.toLowerCase() : undefined;
    return language ?? (statement.kind === 'DoStmt' ? 'plpgsql' : undefined);
}

/**
Find the dollar-quoted body of a function or of a DO block in the file text, so that its lines keep their file
positions.
*/
export function findDollarBody(text: string, statement: CodeBlock): SqlText | undefined {
    const literal = findBodyLiteral(statement);
    if (literal === undefined) return undefined;
    const statementText = text.slice(statement.start, statement.end);
    for (const { start, end, kind } of listSqlTokens(statementText)) {
        if (kind !== 'dollar') continue;
        const tagLength = statementText.indexOf('$', start + 1) - start + 1;
        const inner = statementText.slice(start + tagLength, end - tagLength);
        if (inner === literal.text) return { start: statement.start + start + tagLength, text: inner };
    }
    return undefined;
}

/**
Map each character of a single-quoted or dollar-quoted body to its position in the enclosing command.
*/
export function findQuotedBody(source: SqlSource, statement: CodeBlock): SqlCommand | undefined {
    const literal = findBodyLiteral(statement);
    if (literal === undefined) return undefined;
    const start = source.offset(literal.location);
    const tokens = listSqlTokens(source.text.slice(start, statement.end));
    for (const token of tokens) {
        if (token.kind === 'dollar' || token.kind === 'other')
            return decodeSqlLiteral(source, start + token.start, literal.text);
    }
    return undefined;
}

export function listInputNames(statement: CodeBlock): Set<string> {
    const names = new Set<string>();
    if (statement.kind === 'CreateFunctionStmt') {
        for (const { name, mode } of listNodeFields(statement.fields.parameters, 'FunctionParameter'))
            if (name !== undefined && mode !== 'FUNC_PARAM_TABLE' && mode !== 'FUNC_PARAM_OUT') names.add(name);
    }
    return names;
}
