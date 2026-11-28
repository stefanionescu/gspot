import { test, expect } from 'bun:test';
import { createRunCache } from '#cli/system/cache.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { SqlStatement, PlpgsqlFunction } from '#cli/types/parsers.ts';

import {
    parsePlpgsql,
    walkStatements,
    findFunctionBody,
    listBodyStatements,
    countFunctionCodeLines,
} from '#cli/parsers/code/plpgsql.ts';
import {
    PLPGSQL_VARIABLES,
    PLPGSQL_CODE_LINES,
    UNDECLARED_LOOP_SQL,
    PLPGSQL_PLACED_USES,
    PLPGSQL_FUNCTION_SQL,
    SQL_LANGUAGE_FUNCTION,
    PLPGSQL_TOP_STATEMENTS,
    PLPGSQL_BODY_STATEMENTS,
} from '#tests/config/parsers/code.ts';

async function readFunction(text: string): Promise<SqlStatement<'CreateFunctionStmt'>> {
    const { statements } = await parseSqlFile(text, createRunCache(process.cwd()));
    const [statement] = statements;
    if (statement?.kind !== 'CreateFunctionStmt') throw new Error('The sample holds no function.');
    return statement;
}

async function readSampleFunction(): Promise<PlpgsqlFunction> {
    const statement = await readFunction(PLPGSQL_FUNCTION_SQL);
    const text = PLPGSQL_FUNCTION_SQL.slice(statement.start, statement.end);
    const parsed = await parsePlpgsql(text, createRunCache(process.cwd()));
    if (parsed === undefined) throw new Error('The sample function does not parse.');
    return parsed;
}

test('a PL/pgSQL function lists its declared variables and its top statements', async () => {
    const parsed = await readSampleFunction();
    expect(parsed.variables).toStrictEqual([...PLPGSQL_VARIABLES]);
    expect(parsed.body.map(({ kind }) => kind)).toStrictEqual([...PLPGSQL_TOP_STATEMENTS]);
    const statements = walkStatements(parsed.body).toArray();
    expect(statements.find(({ kind }) => kind === 'execsql')?.targets).toStrictEqual(['v_total']);
    expect(statements.find(({ kind }) => kind === 'fors')?.children.map(({ kind }) => kind)).toStrictEqual(['if']);
});

test('an exception block lists the conditions and statements of each catch', async () => {
    const parsed = await readSampleFunction();
    const catches = parsed.body.at(-1)?.catches ?? [];
    expect(
        catches.map(({ conditions, statements }) => ({
            conditions,
            statements: statements.map(({ kind, expressions }) => ({ kind, expressions })),
        })),
    ).toStrictEqual([{ conditions: ['others'], statements: [{ kind: 'raise', expressions: ['SQLERRM'] }] }]);
});

test('the SQL statements of a PL/pgSQL body keep their file positions', async () => {
    const statement = await readFunction(PLPGSQL_FUNCTION_SQL);
    const placed = await listBodyStatements(PLPGSQL_FUNCTION_SQL, statement, createRunCache(process.cwd()));
    expect(
        placed.map(({ start, text }) => ({
            ...getPosition(PLPGSQL_FUNCTION_SQL, start),
            text: text.split('\n', 1)[0],
        })),
    ).toStrictEqual([...PLPGSQL_BODY_STATEMENTS]);
});

test('each placed query says whether it fills variables, and which source text it leaves blank', async () => {
    const statement = await readFunction(PLPGSQL_FUNCTION_SQL);
    const placed = await listBodyStatements(PLPGSQL_FUNCTION_SQL, statement, createRunCache(process.cwd()));
    expect(
        placed.map(({ fills, blanked }) => ({
            fills,
            blanked: blanked.map(({ start, end }) => PLPGSQL_FUNCTION_SQL.slice(start, end)),
        })),
    ).toStrictEqual(PLPGSQL_PLACED_USES.map(({ fills, blanked }) => ({ fills, blanked: [...blanked] })));
});

test('a SQL function body is one statement that ends with a semicolon', async () => {
    const statement = await readFunction(SQL_LANGUAGE_FUNCTION);
    const placed = await listBodyStatements(SQL_LANGUAGE_FUNCTION, statement, createRunCache(process.cwd()));
    expect(placed).toStrictEqual([
        { start: SQL_LANGUAGE_FUNCTION.indexOf('$$') + 2, text: ' SELECT 1;', fills: true, blanked: [] },
    ]);
});

test('code lines leave out blank lines, comments, and bare DECLARE, BEGIN, and END lines', async () => {
    const statement = await readFunction(PLPGSQL_FUNCTION_SQL);
    const body = findFunctionBody(PLPGSQL_FUNCTION_SQL, statement);
    expect(countFunctionCodeLines(body?.text ?? '')).toBe(PLPGSQL_CODE_LINES);
});

test('a body that Postgres would refuse gives no function and no statements', async () => {
    const statement = await readFunction(UNDECLARED_LOOP_SQL);
    const cache = createRunCache(process.cwd());
    expect(await parsePlpgsql(UNDECLARED_LOOP_SQL.slice(statement.start, statement.end), cache)).toBeUndefined();
    expect(await listBodyStatements(UNDECLARED_LOOP_SQL, statement, cache)).toStrictEqual([]);
});
