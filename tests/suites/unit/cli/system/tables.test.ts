import { test, expect } from 'bun:test';
import { isTable, joinTables, normalizeTables } from '#cli/system/tables.ts';

test('joinTables refuses a key that two tables hold', () => {
    expect(joinTables([{ first: 1 }, { second: 2 }])).toStrictEqual({ first: 1, second: 2 });
    expect(() => joinTables([{ first: 1 }, { first: 2 }])).toThrow('Two registry tables hold first.');
});

test('normalizing parsed tables keeps dates and the order of values in an array', () => {
    const date = new Date('2026-01-01');
    const rows = [{ created: date, name: 'first' }, { name: 'second' }];
    const parsed = normalizeTables({ rows });
    expect(isTable(rows)).toBe(false);
    expect(isTable(date)).toBe(false);
    if (!isTable(parsed)) throw new Error('Expected the document to be a table.');
    expect(Object.getPrototypeOf(parsed)).toBeNull();
    const records = parsed['rows'];
    expect(records).toEqual(rows);
    if (!Array.isArray(records) || !isTable(records[0])) throw new Error('Expected an array of tables.');
    expect(Object.getPrototypeOf(records[0])).toBeNull();
    expect(records[0]['created']).toBe(date);
});
