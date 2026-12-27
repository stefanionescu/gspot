import { test, expect } from 'bun:test';
import { openRunCache } from '#cli/system/cache.ts';
import { isSqlfluffFindingKept } from '#cli/configurations/language/sql/misreads.ts';
import { buildSqlfluffInput, mapSqlfluffFinding } from '#cli/configurations/language/sql/sqlfluff-input.ts';
import { SQLFLUFF_OFFSETS, SQLFLUFF_PARAMETERS } from '#tests/config/configurations/language/sql/sqlfluff.ts';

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

test.each(['RF02', 'RF03'])('%s excludes parameter references only inside their routine', async (rule) => {
    const { source, positions } = SQLFLUFF_PARAMETERS;
    const copy = await buildSqlfluffInput(source, openRunCache(process.cwd()), 'lint');
    expect(copy.text).toBe(source);
    expect(copy.references).toBe(source.replace('SELECT a, p_id, "Key"', 'SELECT 0, 0000, 00000'));
    const finding = { check: 'sql/sqlfluff', file: 'file.sql', rule, message: 'Unqualified reference', fixable: false };
    for (const { line, columns, keep } of positions) {
        for (const column of columns) {
            const placed = { ...finding, line, column };
            expect(mapSqlfluffFinding(placed, copy)).toStrictEqual(placed);
            expect(isSqlfluffFindingKept(placed, copy.source)).toBe(keep);
        }
    }
});

test('AM09 considers the row limit on the same SELECT as the zero offset', async () => {
    const { source, planning, reported } = SQLFLUFF_OFFSETS;
    const copy = await buildSqlfluffInput(source, openRunCache(process.cwd()), 'lint');
    expect(copy.text).toBe(source);
    const finding = { check: 'sql/sqlfluff', file: 'file.sql', rule: 'AM09', message: 'Missing order', fixable: false };
    for (const [line, column] of planning) {
        expect(isSqlfluffFindingKept({ ...finding, line, column }, copy.source)).toBe(false);
    }
    for (const [line, column] of reported) {
        expect(isSqlfluffFindingKept({ ...finding, line, column }, copy.source)).toBe(true);
    }
});
