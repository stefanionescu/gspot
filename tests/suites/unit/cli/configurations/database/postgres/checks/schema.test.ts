import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import type { Schema } from '#cli/types/configurations/postgres.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { DEFAULT_NAME_CASES, DATABASE_SCHEMA_CASES } from '#tests/config/configurations/database/postgres/schema.ts';

import {
    TABLE_COLUMN_CASES,
    DROPPED_SCHEMA_CASE,
    FUNCTION_STATE_CASES,
    FUNCTION_SETTINGS_CASE,
} from '#tests/config/configurations/database/postgres/declarations.ts';

async function buildMigratedSchema(texts: readonly string[]): Promise<Schema> {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        ...Object.fromEntries(texts.map((text, index) => [`migrations/${String(index + 1)}_change.sql`, text])),
    });
    const session = await openSession(sandbox.path);
    return buildDatabaseSchema(
        await readParsedMigrations(session, planSandboxCheck(session, 'postgres/foreign-key-indexes')),
    );
}

test.each([...DATABASE_SCHEMA_CASES, ...DEFAULT_NAME_CASES])('$name', async ({ files, fingerprints }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['postgres']), ...files });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/foreign-key-indexes');
    expect(findings.map(({ fingerprint }) => fingerprint)).toStrictEqual([...fingerprints]);
});

test.each([...FUNCTION_STATE_CASES])('$name', async ({ migrations, functions: expected }) => {
    const schema = await buildMigratedSchema(migrations);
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
    const schema = await buildMigratedSchema(FUNCTION_SETTINGS_CASE.migrations);
    const settings = schema.functions
        .values()
        .map(({ name, settings: values }) => [name, [...values]])
        .toArray();
    expect<object>(settings).toStrictEqual(FUNCTION_SETTINGS_CASE.settings);
});

test.each([...TABLE_COLUMN_CASES])('$name', async ({ migrations, columns }) => {
    const schema = await buildMigratedSchema(migrations);
    expect<object>([...schema.columns]).toStrictEqual(columns);
});

test('a dropped schema takes every entry in it and every foreign key into it, and keeps the entries of another schema', async () => {
    const schema = await buildMigratedSchema(DROPPED_SCHEMA_CASE.migrations);
    const functions = schema.functions
        .values()
        .map(({ name, callableByPublic }) => [name, callableByPublic])
        .toArray();
    expect<object>({
        indexed: schema.indexed.keys().toArray(),
        foreignKeys: schema.foreignKeys.map(({ table }) => table),
        secured: [...schema.secured],
        functions,
    }).toStrictEqual(DROPPED_SCHEMA_CASE.remaining);
});
