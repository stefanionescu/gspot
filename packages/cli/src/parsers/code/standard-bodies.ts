import { replaceRanges } from '#cli/system/text/positions.ts';
import { BODY_RETURN, ATOMIC_FRAME } from '#cli/config/parsers/code.ts';
import type { SqlStatement, StandardBody } from '#cli/types/parsers.ts';
import { walkSqlNodes, listSqlTokens, listNodeFields, listTextOffsets } from '#cli/parsers/code/sql.ts';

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
    const masked = replaceRanges(text, ' '.repeat(text.length), listSqlTokens(text).toArray());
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
