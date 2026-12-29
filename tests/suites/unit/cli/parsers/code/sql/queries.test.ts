import { test, expect } from 'bun:test';
import { openRunCache } from '#cli/system/cache.ts';
import type { RunCache } from '#cli/types/system.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { findDollarBody } from '#cli/parsers/code/sql/bodies.ts';
import { parseSqlFile } from '#cli/parsers/code/sql/statements.ts';
import type { SqlText, CodeBlock } from '#cli/types/parsers/sql.ts';
import { listLintQueries, listBodyStatements } from '#cli/parsers/code/sql/queries.ts';

import {
    MULTIBYTE_INTO,
    TRIGGER_ASSIGNMENTS,
    UNDECLARED_LOOP_SQL,
    BODY_STATEMENT_CASES,
    PLPGSQL_FUNCTION_SQL,
    PLPGSQL_LINT_QUERIES,
    SQL_LANGUAGE_FUNCTION,
} from '#tests/config/parsers/code/sql.ts';

/**
Parse a sample and list what a reader of bodies finds in the body of its first statement, a function or a DO block.
*/
async function listFromBody<Found>(
    text: string,
    listBodyEntries: (text: string, statement: CodeBlock, body: SqlText, cache: RunCache) => Promise<Found[]>,
): Promise<Found[]> {
    const cache = openRunCache(process.cwd());
    const parsed = await parseSqlFile(text, cache);
    const [statement] = parsed.statements;
    if (statement?.kind !== 'CreateFunctionStmt' && statement?.kind !== 'DoStmt')
        throw new Error('The sample holds no function and no DO block.');
    const body = findDollarBody(text, statement);
    if (body === undefined) throw new Error('The sample holds no body in dollar quotes.');
    return listBodyEntries(text, statement, body, cache);
}

test('lint queries preserve the source positions of PL/pgSQL statements and expressions', async () => {
    const queries = await listFromBody(PLPGSQL_FUNCTION_SQL, listLintQueries);
    expect(
        queries.map(({ start, text, source, positional, blanked }) => ({
            ...getPosition(PLPGSQL_FUNCTION_SQL, start),
            text: text.split('\n', 1)[0],
            source: PLPGSQL_FUNCTION_SQL.slice(source.start, source.end).split('\n', 1)[0],
            positional,
            blanked: blanked.map((range) => PLPGSQL_FUNCTION_SQL.slice(range.start, range.end)),
        })),
    ).toStrictEqual(PLPGSQL_LINT_QUERIES.map((query) => ({ ...query, blanked: [...query.blanked] })));
});

test('a lint query blanks a multibyte INTO target without moving the FROM clause', async () => {
    const queries = await listFromBody(MULTIBYTE_INTO, listLintQueries);
    const start = MULTIBYTE_INTO.indexOf('SELECT');
    const target = MULTIBYTE_INTO.indexOf('INTO');
    const end = MULTIBYTE_INTO.indexOf(';', start);
    expect(queries).toMatchObject([
        {
            start,
            text: 'SELECT 1          FROM data;',
            synthetic: false,
            source: { start, end },
            blanked: [{ start: target, end: target + 'INTO "数"'.length }],
        },
    ]);
    expect(await listFromBody(MULTIBYTE_INTO, listBodyStatements)).toMatchObject([{ kind: 'SelectStmt', start, end }]);
});

test('a SQL function body is one statement that ends with a semicolon', async () => {
    const start = SQL_LANGUAGE_FUNCTION.indexOf('$$') + 2;
    expect(await listFromBody(SQL_LANGUAGE_FUNCTION, listLintQueries)).toStrictEqual([
        {
            names: new Set(),
            start,
            text: ' SELECT 1;',
            source: { start, end: start + ' SELECT 1'.length },
            positional: true,
            synthetic: false,
            blanked: [],
        },
    ]);
});

test('a rejected function body yields no lint queries', async () => {
    expect(await listFromBody(UNDECLARED_LOOP_SQL, listLintQueries)).toStrictEqual([]);
});

test('a DO block exposes queries and expressions to the linter', async () => {
    const queries = await listFromBody(
        'DO $$\nBEGIN\n    IF app.is_ready() THEN\n        DELETE FROM app.items;\n    END IF;\nEND\n$$;\n',
        listLintQueries,
    );
    expect(queries.map(({ text }) => text)).toStrictEqual(['SELECT app.is_ready();', 'DELETE FROM app.items;']);
});

test('a scalar or a record assignment exposes just its value at the original position', async () => {
    const queries = await listFromBody(TRIGGER_ASSIGNMENTS, listLintQueries);
    expect(
        queries.map(({ text, source }) => [text, TRIGGER_ASSIGNMENTS.slice(source.start, source.end)]),
    ).toStrictEqual([
        ['SELECT trim(NEW.name);', 'trim(NEW.name)'],
        ['SELECT upper(label);', 'upper(label)'],
    ]);
});

test.each([...BODY_STATEMENT_CASES])(
    'the statements of $name stand at their file positions',
    async ({ sql, statements }) => {
        const listed = await listFromBody(sql, listBodyStatements);
        expect(listed.map(({ kind, start }) => ({ kind, ...getPosition(sql, start) }))).toStrictEqual([...statements]);
    },
);
