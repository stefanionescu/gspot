import { test, expect } from 'bun:test';
import { openRunCache } from '#cli/system/cache.ts';
import { parseSqlFile } from '#cli/parsers/code/sql/statements.ts';
import { listPostgresTokens } from '#cli/parsers/code/sql/tokens.ts';
import { QUERY_TARGETS, SQL_REFERENCES } from '#tests/config/parsers/code/sql.ts';
import { listSqlUses, listSqlReferences } from '#cli/parsers/code/sql/references.ts';

test.each([...SQL_REFERENCES])('$name', async ({ text, positions }) => {
    const cache = openRunCache(process.cwd());
    const { source, statements, error } = await parseSqlFile(text, cache);
    expect(error).toBeUndefined();
    const references = listSqlReferences(statements, new Set(['p']));
    const names = listPostgresTokens(source)
        .filter(({ location }) => references.has(location))
        .map(({ text: name, location }) => [name, references.get(location)]);
    expect(names).toStrictEqual(positions.map(([name, kind]) => [name, kind]));
    expect(references.size).toBe(positions.length);
});

test('a CTE shadows its table, and an insert column list is a write, not a call', async () => {
    const { statements, error } = await parseSqlFile(QUERY_TARGETS, openRunCache(process.cwd()));
    expect(error).toBeUndefined();
    const uses = statements
        .flatMap((statement) => listSqlUses(statement))
        .filter((use) => use.kind !== 'field' && use.kind !== 'expression');
    expect(uses).toMatchObject([
        { kind: 'relation', relation: { relname: 'accounts' } },
        { kind: 'relation', relation: { relname: 'log' }, write: { event: 'INSERT', columns: ['id'] } },
        { kind: 'function', call: { funcname: [{ String: { sval: 'app' } }, { String: { sval: 'allowed' } }] } },
        { kind: 'type', type: { names: [{ String: { sval: 'app' } }, { String: { sval: 'account_id' } }] } },
        { kind: 'relation', write: { event: 'UPDATE', columns: ['id', 'paid'], unchanged: ['id'] } },
        { kind: 'procedure', call: { funcname: [{ String: { sval: 'app' } }, { String: { sval: 'save' } }] } },
    ]);
});

test('TRUNCATE writes each table, while UPDATE reads its source relation', async () => {
    const { statements, error } = await parseSqlFile(
        'TRUNCATE first_log,second_log; UPDATE first_log SET id=s.id FROM second_log s;',
        openRunCache(process.cwd()),
    );
    expect(error).toBeUndefined();
    const uses = statements.flatMap((statement) => listSqlUses(statement)).filter((use) => use.kind === 'relation');
    expect(uses.map(({ relation, write }) => [relation.relname, write?.event])).toStrictEqual([
        ['first_log', 'TRUNCATE'],
        ['second_log', 'TRUNCATE'],
        ['first_log', 'UPDATE'],
        ['second_log', undefined],
    ]);
});
