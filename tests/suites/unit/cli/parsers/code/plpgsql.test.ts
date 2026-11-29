import { test, expect } from 'bun:test';
import { createRunCache } from '#cli/system/cache.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import type { SqlStatement, PlpgsqlFunction } from '#cli/types/parsers.ts';
import { parsePlpgsql, walkStatements, findFunctionBody, countFunctionCodeLines } from '#cli/parsers/code/plpgsql.ts';

import {
    PLPGSQL_VARIABLES,
    PLPGSQL_CODE_LINES,
    UNDECLARED_LOOP_SQL,
    PLPGSQL_FUNCTION_SQL,
    PLPGSQL_TOP_STATEMENTS,
} from '#tests/config/parsers/code/plpgsql.ts';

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

test('a PL/pgSQL function lists its names, its generic records, and each expression with its mode and line', async () => {
    const parsed = await readSampleFunction();
    expect(new Set(parsed.names)).toStrictEqual(
        new Set(['p_order_id', 'p_note', 'found', 'c_limit', 'v_total', 'v_id', 'r', 'sqlstate', 'sqlerrm']),
    );
    expect(parsed.records).toStrictEqual(['r']);
    const statements = walkStatements(parsed.body).toArray();
    expect(statements.find(({ kind }) => kind === 'if')?.sources).toStrictEqual([
        { text: 'r.id IS NULL', mode: 2, line: 20 },
    ]);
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

test('code lines leave out blank lines, comments, and bare DECLARE, BEGIN, and END lines', async () => {
    const statement = await readFunction(PLPGSQL_FUNCTION_SQL);
    const body = findFunctionBody(PLPGSQL_FUNCTION_SQL, statement);
    expect(countFunctionCodeLines(body?.text ?? '')).toBe(PLPGSQL_CODE_LINES);
});

test('a body that Postgres would refuse gives no function', async () => {
    const statement = await readFunction(UNDECLARED_LOOP_SQL);
    const cache = createRunCache(process.cwd());
    expect(await parsePlpgsql(UNDECLARED_LOOP_SQL.slice(statement.start, statement.end), cache)).toBeUndefined();
});
