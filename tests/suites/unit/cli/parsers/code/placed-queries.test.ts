import { test, expect } from 'bun:test';
import { openRunCache } from '#cli/system/cache.ts';
import type { RunCache } from '#cli/types/system.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { findFunctionBody } from '#cli/parsers/code/plpgsql.ts';
import type { CodeBlock, BodyStatement } from '#cli/types/parsers.ts';
import { listPlacedQueries, listBodyStatements } from '#cli/parsers/code/placed-queries.ts';

import {
    TRIGGER_ASSIGNMENTS,
    UNDECLARED_LOOP_SQL,
    BODY_STATEMENT_CASES,
    PLPGSQL_FUNCTION_SQL,
    SQL_LANGUAGE_FUNCTION,
    PLPGSQL_PLACED_QUERIES,
} from '#tests/config/parsers/code/plpgsql.ts';

/**
Parse a sample and list what a reader of bodies finds in the body of its first statement, a function or a DO block.
*/
async function listFromBody<Found>(
    text: string,
    readBody: (text: string, statement: CodeBlock, body: BodyStatement, cache: RunCache) => Promise<Found[]>,
): Promise<Found[]> {
    const cache = openRunCache(process.cwd());
    const parsed = await parseSqlFile(text, cache);
    const [statement] = parsed.statements;
    if (statement?.kind !== 'CreateFunctionStmt' && statement?.kind !== 'DoStmt')
        throw new Error('The sample holds no function and no DO block.');
    const body = findFunctionBody(text, statement);
    if (body === undefined) throw new Error('The sample holds no body in dollar quotes.');
    return readBody(text, statement, body, cache);
}

test('the queries and expressions of a PL/pgSQL body are placed as SQL at their file positions', async () => {
    const placed = await listFromBody(PLPGSQL_FUNCTION_SQL, listPlacedQueries);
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
    expect(await listFromBody(SQL_LANGUAGE_FUNCTION, listPlacedQueries)).toStrictEqual([
        {
            names: new Set(),
            start,
            text: ' SELECT 1;',
            source: { start, end: start + ' SELECT 1'.length },
            fills: true,
            blanked: [],
        },
    ]);
});

test('a body that Postgres would refuse places nothing', async () => {
    expect(await listFromBody(UNDECLARED_LOOP_SQL, listPlacedQueries)).toStrictEqual([]);
});

test('a DO block places its queries and expressions as a function body does', async () => {
    const placed = await listFromBody(
        'DO $$\nBEGIN\n    IF app.is_ready() THEN\n        DELETE FROM app.items;\n    END IF;\nEND\n$$;\n',
        listPlacedQueries,
    );
    expect(placed.map(({ text }) => text)).toStrictEqual(['SELECT app.is_ready();', 'DELETE FROM app.items;']);
});

test('a scalar or a record assignment exposes just its value at the original position', async () => {
    const placed = await listFromBody(TRIGGER_ASSIGNMENTS, listPlacedQueries);
    expect(placed.map(({ text, source }) => [text, TRIGGER_ASSIGNMENTS.slice(source.start, source.end)])).toStrictEqual(
        [
            ['SELECT trim(NEW.name);', 'trim(NEW.name)'],
            ['SELECT upper(label);', 'upper(label)'],
        ],
    );
});

test.each([...BODY_STATEMENT_CASES])(
    'the statements of $name stand at their file positions',
    async ({ sql, statements }) => {
        const listed = await listFromBody(sql, listBodyStatements);
        expect(listed.map(({ kind, start }) => ({ kind, ...getPosition(sql, start) }))).toStrictEqual([...statements]);
    },
);
