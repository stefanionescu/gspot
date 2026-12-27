import { test, expect } from 'bun:test';
import { openRunCache } from '#cli/system/cache.ts';
import { buildSqlfluffInput, mapSqlfluffFinding } from '#cli/configurations/language/sql/sqlfluff-input.ts';

test.each([
    { name: 'LF', end: '\n' },
    { name: 'CRLF', end: '\r\n' },
])('the $name lint copy locates SQL after two multiline savepoints and a Unicode character', async ({ end }) => {
    const source = `SAVEPOINT${end}  "hi"; SELECT '🐙', 1; ROLLBACK TO SAVEPOINT${end} "hi";SELECT 42;`;
    const cache = openRunCache(process.cwd());
    const copy = await buildSqlfluffInput(source, cache, 'lint');
    expect(copy.text).toBe(`SELECT '000000${end}'; SELECT '🐙', 1; SELECT '00000000000000000${end}';SELECT 42;`);
    const finding = {
        check: 'sql/sqlfluff',
        file: 'file.sql',
        rule: 'LT01',
        message: 'Expected whitespace',
        fixable: true,
    };
    expect(mapSqlfluffFinding({ ...finding, line: 1, column: 1 }, copy)).toBeUndefined();
    expect(mapSqlfluffFinding({ ...finding, line: 2, column: 16 }, copy)).toStrictEqual({
        ...finding,
        line: 2,
        column: 22,
    });
    expect(mapSqlfluffFinding({ ...finding, line: 3, column: 3 }, copy)).toStrictEqual({
        ...finding,
        line: 3,
        column: 7,
    });
});
