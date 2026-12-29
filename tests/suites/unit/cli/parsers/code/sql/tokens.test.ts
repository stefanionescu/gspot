import { test, expect } from 'bun:test';
import { replaceRanges } from '#cli/system/text/positions.ts';
import { MASKED_SQL, MASKED_SQL_RESULT } from '#tests/config/parsers/code/sql.ts';
import { listSqlTokens, listPostgresTokens, findClosingBracket } from '#cli/parsers/code/sql/tokens.ts';

test('masked SQL blanks strings, comments, and dollar bodies and keeps every offset', () => {
    const tokens = listSqlTokens(MASKED_SQL).toArray();
    expect(replaceRanges(MASKED_SQL, ' '.repeat(MASKED_SQL.length), tokens)).toBe(MASKED_SQL_RESULT);
});

test('the closing bracket skips nested brackets, and an unclosed bracket has none', () => {
    expect(findClosingBracket('f(a, g(b), c) x', 1)).toBe(12);
    expect(findClosingBracket('f(a, g(b', 1)).toBe(-1);
});

test.each(['E', 'e'])('SQL recognizes %s strings only at a token boundary', (letter) => {
    const escaped = String.raw` ${letter}'it\'s'`;
    expect([...listSqlTokens(escaped)]).toStrictEqual([{ start: 1, end: escaped.length, kind: 'other' }]);
    const word = `cod${letter}'abc'`;
    expect([...listSqlTokens(word)]).toStrictEqual([{ start: 4, end: word.length, kind: 'other' }]);
});

test('a long quoted JSON value occupies one token and preserves the byte offsets after it', () => {
    const quoted = `'{"name":"${'é'.repeat(4096)}"}'`;
    const prefix = `SELECT ${quoted}, /* ${'x'.repeat(2500)} */ `;
    const text = `${prefix}p_city;`;
    const tokens = listPostgresTokens(text);
    expect(tokens.map(({ text: word }) => word)).toStrictEqual(['SELECT', quoted, ',', 'p_city', ';']);
    expect(tokens[3]).toMatchObject({ text: 'p_city', start: prefix.length, location: Buffer.byteLength(prefix) });
});
