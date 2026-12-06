import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { TYPO } from '#tests/config/setup/configurations.ts';
import { getPosition, replaceRanges } from '#cli/system/text/positions.ts';
import { NESTED_COMMENT_SQL, QUOTED_PSQL_SOURCES } from '#tests/config/parsers/comments.ts';
import { parseSqlFile, listSqlTokens, listTextOffsets, findClosingBracket } from '#cli/parsers/code/sql.ts';
import { MASKED_SQL, MASKED_SQL_RESULT, BYTE_LOCATION_SAMPLE } from '#tests/config/parsers/code/plpgsql.ts';

test('empty SQL has no statements', async () => {
    const result = await parseSqlFile('', {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    });
    expect(result.error).toBeUndefined();
    expect(result.statements).toStrictEqual([]);
});

test('SQL statement positions skip nested comments and count each Unicode character as one column', async () => {
    const parsed = await parseSqlFile(NESTED_COMMENT_SQL, {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    });
    expect(parsed.error).toBeUndefined();
    expect(parsed.statements.map((statement) => statement.kind)).toStrictEqual(['DropStmt', 'SelectStmt']);
    expect(parsed.statements.map((statement) => getPosition(NESTED_COMMENT_SQL, statement.start))).toStrictEqual([
        { line: 5, column: 1 },
        { line: 8, column: 2 },
    ]);
});

test('each SQL statement ends before its semicolon, and the last one at the end of the text', async () => {
    const text = 'SELECT 1;\nSELECT 2';
    const parsed = await parseSqlFile(text, {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    });
    expect(parsed.statements.map(({ start, end }) => text.slice(start, end))).toStrictEqual(['SELECT 1', 'SELECT 2']);
});

test('psql commands and variables keep error positions and PostgreSQL casts', async () => {
    const text = [
        String.raw`\set account '前言'`,
        'SELECT :account::int, :\'label\', :"column" FROM :table;',
        'SELECT 1+:value, account$tag$ FROM user_accounts;',
        `${TYPO.select} 2;`,
    ].join('\n');
    const broken = await parseSqlFile(text, {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    });
    expect(broken.error).toStrictEqual({ text: `syntax error at or near "${TYPO.select}"`, line: 4, column: 1 });
    const corrected = await parseSqlFile(
        text.replace(`${TYPO.select} 2`, () => 'SELECT 2'),
        { root: realpathSync(process.cwd()), sources: new Map(), texts: new WeakMap(), values: new Map() },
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
    const parsed = await parseSqlFile(text, {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    });
    expect(parsed.error).toBeUndefined();
    expect(parsed.source).toBe(text);
    expect(parsed.variables).toStrictEqual([]);
    const unclosedComment = await parseSqlFile('SELECT 1; /* :unclosed', {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    });
    expect(unclosedComment.error).toStrictEqual({
        text: 'unterminated /* comment at or near "/* :unclosed"',
        line: 1,
        column: 11,
    });
});

test('an SQL error after Unicode points at the right token', async () => {
    const text = `SELECT '前言😀', :value; ${TYPO.select} 2;`;
    const parsed = await parseSqlFile(text, {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    });
    expect(parsed.error).toStrictEqual({
        text: `syntax error at or near "${TYPO.select}"`,
        line: 1,
        column: text.lastIndexOf(TYPO.select) + 1,
    });
});

test.each(["'", "E'", '"'])('an unterminated SQL %s value gives the parser error at its start', async (opener) => {
    const text = `SELECT ${opener}:value\n\\set literal\n-- :sample`;
    const parsed = await parseSqlFile(text, {
        root: realpathSync(process.cwd()),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    });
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
