import { test, expect } from 'bun:test';
import { openRunCache } from '#cli/system/cache.ts';
import { TYPO } from '#tests/config/setup/configurations.ts';
import { getPosition, replaceRanges } from '#cli/system/text/positions.ts';

import {
    parseSqlFile,
    listSqlTokens,
    listTextOffsets,
    listPostgresTokens,
    findClosingBracket,
} from '#cli/parsers/code/sql.ts';
import {
    MASKED_SQL,
    MASKED_SQL_RESULT,
    NESTED_COMMENT_SQL,
    QUOTED_PSQL_SOURCES,
    BYTE_LOCATION_SAMPLE,
} from '#tests/config/parsers/code/plpgsql.ts';

test('empty SQL has no statements', async () => {
    const result = await parseSqlFile('', openRunCache(process.cwd()));
    expect(result.error).toBeUndefined();
    expect(result.statements).toStrictEqual([]);
});

test('SQL statement positions skip nested comments and count each Unicode character as one column', async () => {
    const parsed = await parseSqlFile(NESTED_COMMENT_SQL, openRunCache(process.cwd()));
    expect(parsed.error).toBeUndefined();
    expect(parsed.statements.map((statement) => statement.kind)).toStrictEqual(['DropStmt', 'SelectStmt']);
    expect(parsed.statements.map((statement) => getPosition(NESTED_COMMENT_SQL, statement.start))).toStrictEqual([
        { line: 5, column: 1 },
        { line: 8, column: 2 },
    ]);
});

test('each SQL statement ends before its semicolon, and the last one at the end of the text', async () => {
    const text = 'SELECT 1;\nSELECT 2';
    const parsed = await parseSqlFile(text, openRunCache(process.cwd()));
    expect(parsed.statements.map(({ start, end }) => text.slice(start, end))).toStrictEqual(['SELECT 1', 'SELECT 2']);
});

test('psql commands and variables keep error positions and PostgreSQL casts', async () => {
    const text = [
        String.raw`\set account '前言'`,
        'SELECT :account::int, :\'label\', :"column" FROM :table;',
        'SELECT 1+:value, account$tag$ FROM user_accounts;',
        `${TYPO.select} 2;`,
    ].join('\n');
    const broken = await parseSqlFile(text, openRunCache(process.cwd()));
    expect(broken.error).toStrictEqual({ text: `syntax error at or near "${TYPO.select}"`, line: 4, column: 1 });
    const corrected = await parseSqlFile(
        text.replace(`${TYPO.select} 2`, () => 'SELECT 2'),
        openRunCache(process.cwd()),
    );
    expect(corrected.error).toBeUndefined();
    expect(corrected.statements.map((statement) => getPosition(text, statement.start))).toStrictEqual([
        { line: 2, column: 1 },
        { line: 3, column: 1 },
        { line: 4, column: 1 },
    ]);
});

test('psql tokens inside quoted SQL and nested comments stay literal', async () => {
    const text = [...QUOTED_PSQL_SOURCES].join('\n');
    const parsed = await parseSqlFile(text, openRunCache(process.cwd()));
    expect(parsed.error).toBeUndefined();
    expect(parsed.source).toBe(text);
    expect(parsed.variables).toStrictEqual([]);
    const unclosedComment = await parseSqlFile('SELECT 1; /* :unclosed', openRunCache(process.cwd()));
    expect(unclosedComment.error).toStrictEqual({
        text: 'unterminated /* comment at or near "/* :unclosed"',
        line: 1,
        column: 11,
    });
});

test('an SQL error after Unicode points at the right token', async () => {
    const text = `SELECT '前言😀', :value; ${TYPO.select} 2;`;
    const parsed = await parseSqlFile(text, openRunCache(process.cwd()));
    expect(parsed.error).toStrictEqual({
        text: `syntax error at or near "${TYPO.select}"`,
        line: 1,
        column: text.lastIndexOf(TYPO.select) + 1,
    });
});

test.each(["'", "E'", '"'])('an unterminated SQL %s value gives the parser error at its start', async (opener) => {
    const text = `SELECT ${opener}:value\n\\set literal\n-- :sample`;
    const parsed = await parseSqlFile(text, openRunCache(process.cwd()));
    expect(parsed.source).toBe(text);
    expect(parsed.variables).toStrictEqual([]);
    const kind = opener === '"' ? 'quoted identifier' : 'quoted string';
    expect(parsed.error).toStrictEqual({
        text: `unterminated ${kind} at or near "${text.slice('SELECT '.length)}"`,
        line: 1,
        column: 8,
    });
});

test('masked SQL blanks strings, comments, and dollar bodies and keeps every offset', () => {
    const tokens = listSqlTokens(MASKED_SQL).toArray();
    expect(replaceRanges(MASKED_SQL, ' '.repeat(MASKED_SQL.length), tokens)).toBe(MASKED_SQL_RESULT);
});

test('the closing bracket skips nested brackets, and an unclosed bracket has none', () => {
    expect(findClosingBracket('f(a, g(b), c) x', 1)).toBe(12);
    expect(findClosingBracket('f(a, g(b', 1)).toBe(-1);
});

test('parse locations become text offsets in their own order, and an unknown location has no offset', () => {
    const { text, locations, offsets } = BYTE_LOCATION_SAMPLE;
    expect(listTextOffsets(text, locations)).toStrictEqual([...offsets]);
});

test.each(['E', 'e'])('SQL recognizes %s strings only at a token boundary', (letter) => {
    const escaped = String.raw` ${letter}'it\'s'`;
    expect([...listSqlTokens(escaped)]).toStrictEqual([{ start: 1, end: escaped.length, kind: 'other' }]);
    const word = `cod${letter}'abc'`;
    expect([...listSqlTokens(word)]).toStrictEqual([{ start: 4, end: word.length, kind: 'other' }]);
});

test('array slices keep their upper bounds beside a psql substitution', async () => {
    const text = 'SELECT items[1:v_count], items[:last], items[lo:hi], :value::int;';
    const parsed = await parseSqlFile(text, openRunCache(process.cwd()));
    expect(parsed.error).toBeUndefined();
    expect(parsed.source).toBe(text.replace(':value', '_value'));
    expect(parsed.variables.map(({ start, end }) => text.slice(start, end))).toStrictEqual([':value']);
});

test('a long quoted JSON value occupies one token and preserves the byte offsets after it', () => {
    const quoted = `'{"name":"${'é'.repeat(4096)}"}'`;
    const prefix = `SELECT ${quoted}, /* ${'x'.repeat(2500)} */ `;
    const text = `${prefix}p_city;`;
    const tokens = listPostgresTokens(text);
    expect(tokens.map(({ text: word }) => word)).toStrictEqual(['SELECT', quoted, ',', 'p_city', ';']);
    expect(tokens[3]).toMatchObject({ text: 'p_city', start: prefix.length, location: Buffer.byteLength(prefix) });
});
