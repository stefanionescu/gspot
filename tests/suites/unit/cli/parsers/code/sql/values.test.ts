import { test, expect } from 'bun:test';
import { openRunCache } from '#cli/system/cache.ts';
import type { SqlValue } from '#cli/types/parsers/sql.ts';
import { QUERY_VALUES } from '#tests/config/parsers/code/sql.ts';
import { getSqlValue, mapSqlSource } from '#cli/parsers/code/sql/values.ts';
import { parseSqlFile, listNodeFields } from '#cli/parsers/code/sql/statements.ts';

test.each(QUERY_VALUES)('maps $value to its literal, parameter or format argument', async ({ value, sql, word }) => {
    const file = 'setup.pgsql';
    const text = `-- α\r\nSELECT ${value};`;
    const parsed = await parseSqlFile(text, openRunCache(process.cwd()));
    expect(parsed.error).toBeUndefined();
    const source = mapSqlSource({ text, origin: (offset) => ({ file, text, offset }) }, parsed);
    const statement = parsed.statements[0]!;
    if (statement.kind !== 'SelectStmt') throw new Error('Expected a SELECT.');
    const expression = listNodeFields(statement.fields.targetList, 'ResTarget')[0]!.val;
    const argument = {
        text: 'visible',
        origin: (offset: number) => ({ file: 'trigger.sql', text: 'visible', offset }),
    };
    const command = getSqlValue(
        expression,
        source,
        new Map<string, SqlValue>([
            ['v_index', { text: '0', origin: source.origin }],
            ['tg_argv', { elements: [source, argument], lower: 0 }],
            ['labels', { elements: [argument], lower: 1 }],
        ]),
    );
    expect(command?.text).toBe(sql);
    expect(command?.origin(sql.indexOf(word))).toStrictEqual(
        word === 'visible' ? argument.origin(0) : { file, text, offset: text.indexOf(word) },
    );
});
