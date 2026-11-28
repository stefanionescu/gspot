import { test, expect } from 'bun:test';
import { createRunCache } from '#cli/system/cache.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import type { Migration } from '#cli/types/configurations/database.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import {
    TABLE_COLUMN_CASES,
    FUNCTION_STATE_CASES,
    DATABASE_SCHEMA_CASES,
} from '#tests/config/configurations/database/migrations.ts';

async function readMigrations(texts: readonly string[]): Promise<Migration[]> {
    const cache = createRunCache(process.cwd());
    return Promise.all(
        texts.map(async (text, index) => {
            const { statements } = await parseSqlFile(text, cache);
            const version = String(index + 1);
            return {
                path: `migrations/${version}_change.sql`,
                name: `${version}_change.sql`,
                version,
                text,
                statements,
            };
        }),
    );
}

test.each([...DATABASE_SCHEMA_CASES])('$name', async ({ migrations, schema: expected }) => {
    const schema = buildDatabaseSchema(await readMigrations(migrations));
    expect<object>({
        tables: schema.tables.keys().toArray(),
        secured: [...schema.secured],
        foreignKeys: schema.foreignKeys.map(({ table, columns }) => `${table} (${columns.join(', ')})`),
        indexed: [...schema.indexed],
    }).toStrictEqual(expected);
});

test.each([...FUNCTION_STATE_CASES])('$name', async ({ migrations, functions: expected }) => {
    const schema = buildDatabaseSchema(await readMigrations(migrations));
    const functions = schema.functions
        .values()
        .map(({ name, volatility, trigger, callableByPublic, grants }) => ({
            name,
            volatility,
            trigger,
            callableByPublic,
            grants: grants.map(({ role }) => role),
        }))
        .toArray();
    expect<object>(functions).toStrictEqual(expected);
});

test.each([...TABLE_COLUMN_CASES])('$name', async ({ migrations, columns }) => {
    const schema = buildDatabaseSchema(await readMigrations(migrations));
    expect<object>([...schema.columns]).toStrictEqual(columns);
});
