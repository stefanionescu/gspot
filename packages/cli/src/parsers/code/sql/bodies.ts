import { BODY_RETURN, ATOMIC_FRAME } from '#cli/config/parsers/sql.ts';
import { listSqlTokens, maskSqlTokens } from '#cli/parsers/code/sql/tokens.ts';
import type { SqlText, CodeBlock, SqlStatement, StandardBody } from '#cli/types/parsers/sql.ts';
import { walkSqlNodes, listNodeFields, listTextOffsets } from '#cli/parsers/code/sql/statements.ts';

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
Get the body of a function or of a DO block as its parse tree holds it. A function keeps it in a list, and a DO block
as one string.
*/
export function getBodySource(statement: CodeBlock): string | undefined {
    const body = listNodeFields(
        statement.kind === 'DoStmt' ? statement.fields.args : statement.fields.options,
        'DefElem',
    ).find(({ defname }) => defname === 'as')?.arg;
    if (body === undefined) return undefined;
    const [listed] = listNodeFields('List' in body ? body.List.items : undefined, 'String');
    return ('String' in body ? body.String.sval : undefined) ?? listed?.sval;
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
export function findFunctionBody(text: string, statement: CodeBlock): SqlText | undefined {
    const source = getBodySource(statement);
    const statementText = text.slice(statement.start, statement.end);
    for (const { start, end, kind } of listSqlTokens(statementText)) {
        if (kind !== 'dollar') continue;
        const tagLength = statementText.indexOf('$', start + 1) - start + 1;
        const inner = statementText.slice(start + tagLength, end - tagLength);
        if (inner === source) return { start: statement.start + start + tagLength, text: inner };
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
