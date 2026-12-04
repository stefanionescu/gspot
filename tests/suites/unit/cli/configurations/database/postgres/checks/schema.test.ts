import { test, expect } from 'bun:test';
import { createRunCache } from '#cli/system/cache.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import type { Migration } from '#cli/types/configurations/database.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { DATABASE_SCHEMA_CASES } from '#tests/config/configurations/database/postgres/schema.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import {
    TABLE_COLUMN_CASES,
    FUNCTION_STATE_CASES,
    FUNCTION_SETTINGS_CASE,
} from '#tests/config/configurations/database/postgres/declarations.ts';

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

test.each([...DATABASE_SCHEMA_CASES])('$name', async ({ files, fingerprints }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['postgres']), ...files });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/foreign-key-indexes');
    expect(findings.map(({ fingerprint }) => fingerprint)).toStrictEqual([...fingerprints]);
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

test('a function keeps the value of each SET clause, unknown for FROM CURRENT, until a RESET or a SET TO DEFAULT', async () => {
    const schema = buildDatabaseSchema(await readMigrations(FUNCTION_SETTINGS_CASE.migrations));
    const settings = schema.functions
        .values()
        .map(({ name, settings: values }) => [name, [...values]])
        .toArray();
    expect<object>(settings).toStrictEqual(FUNCTION_SETTINGS_CASE.settings);
});

test.each([...TABLE_COLUMN_CASES])('$name', async ({ migrations, columns }) => {
    const schema = buildDatabaseSchema(await readMigrations(migrations));
    expect<object>([...schema.columns]).toStrictEqual(columns);
});
