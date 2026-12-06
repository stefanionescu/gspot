import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import type { RunCache } from '#cli/types/system.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { listPlacedQueries } from '#cli/parsers/code/placed-queries.ts';

import {
    UNDECLARED_LOOP_SQL,
    PLPGSQL_FUNCTION_SQL,
    SQL_LANGUAGE_FUNCTION,
    PLPGSQL_PLACED_QUERIES,
} from '#tests/config/parsers/code/plpgsql.ts';

async function placeQueries(text: string): ReturnType<typeof listPlacedQueries> {
    const cache: RunCache = {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
    const parsed = await parseSqlFile(text, cache);
    const [statement] = parsed.statements;
    if (statement?.kind !== 'CreateFunctionStmt' && statement?.kind !== 'DoStmt')
        throw new Error('The sample holds no function and no DO block.');
    return listPlacedQueries(text, statement, cache);
}

test('the queries and expressions of a PL/pgSQL body are placed as SQL at their file positions', async () => {
    const placed = await placeQueries(PLPGSQL_FUNCTION_SQL);
    expect(
        placed.map(({ start, text, source, fills, blanked }) => ({
            ...getPosition(PLPGSQL_FUNCTION_SQL, start),
            text: text.split('\n', 1)[0],
            source: PLPGSQL_FUNCTION_SQL.slice(source.start, source.end).split('\n', 1)[0],
            fills,
            blanked: blanked.map((range) => PLPGSQL_FUNCTION_SQL.slice(range.start, range.end)),
        })),
    ).toStrictEqual(PLPGSQL_PLACED_QUERIES.map((query) => ({ ...query, blanked: [...query.blanked] })));
});

test('a SQL function body is one statement that ends with a semicolon', async () => {
    const start = SQL_LANGUAGE_FUNCTION.indexOf('$$') + 2;
    expect(await placeQueries(SQL_LANGUAGE_FUNCTION)).toStrictEqual([
        { start, text: ' SELECT 1;', source: { start, end: start + ' SELECT 1'.length }, fills: true, blanked: [] },
    ]);
});

test('a body that Postgres would refuse places nothing', async () => {
    expect(await placeQueries(UNDECLARED_LOOP_SQL)).toStrictEqual([]);
});

test('a DO block places its queries and expressions as a function body does', async () => {
    const placed = await placeQueries(
        'DO $$\nBEGIN\n    IF app.is_ready() THEN\n        DELETE FROM app.items;\n    END IF;\nEND\n$$;\n',
    );
    expect(placed.map(({ text }) => text)).toStrictEqual(['SELECT app.is_ready();', 'DELETE FROM app.items;']);
});
