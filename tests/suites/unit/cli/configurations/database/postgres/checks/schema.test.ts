import { test, expect } from 'bun:test';
import { openSession } from '#cli/engine/session.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import type { Schema } from '#cli/types/configurations/postgres/schema.ts';
import { runSandboxCheck, runSandboxChecks, planSandboxCheck } from '#tests/setup/cli/checks.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { ROUTINE_LOOKUPS, OMITTED_SIGNATURES } from '#tests/config/configurations/database/postgres/routines.ts';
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
    using session = await openSession(sandbox.path);
    return buildDatabaseSchema(
        await readParsedMigrations(session, planSandboxCheck(session, 'postgres/foreign-key-indexes')),
        session.cache,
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

test('a schema is shared only for the same ordered sources in the same session and scope', async () => {
    const path = 'migrations/1_items.sql';
    const text = 'CREATE TABLE items (id int);';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { scopes: [{ path: 'child', configurations: ['postgres'] }] }),
        [path]: text,
        [`child/${path}`]: text,
    });
    using session = await openSession(sandbox.path);
    async function readSchema(check: string, scope = '') {
        const planned = planSandboxCheck(session, check, { scope });
        const migrations = await readParsedMigrations(session, planned);
        return buildDatabaseSchema(migrations, session.cache);
    }
    const snapshot = await readSchema('postgres/grants');
    expect(snapshot.tables.keys().toArray()).toStrictEqual(['public.items']);
    expect(await readSchema('postgres/foreign-key-indexes')).toBe(snapshot);
    expect(await readSchema('postgres/foreign-key-indexes', 'child')).not.toBe(snapshot);
    session.cache.sources.set(path, Buffer.from('CREATE TABLE products (id int);'));
    const changed = await readSchema('postgres/grants');
    expect(changed).not.toBe(snapshot);
    expect(changed.tables.keys().toArray()).toStrictEqual(['public.products']);
    expect(snapshot.tables.keys().toArray()).toStrictEqual(['public.items']);
});

test('routine lookup respects procedures, OUT arguments, moves, drops and explicit grants', async () => {
    const schema = await buildMigratedSchema([OMITTED_SIGNATURES]);
    expect(
        [...schema.functions].map(([key, { definer, callableByPublic, grants }]) => ({
            key,
            definer,
            callableByPublic,
            roles: grants.map(({ role }) => role),
        })),
    ).toStrictEqual([
        { key: 'app.mix(text)', definer: true, callableByPublic: false, roles: [] },
        { key: 'private.renamed(int4)', definer: true, callableByPublic: true, roles: ['staff'] },
    ]);
});

for (const level of ['basic', 'all'] as const) {
    test.each(ROUTINE_LOOKUPS)(
        `ALTER FUNCTION $name keeps the original signature at level ${level}`,
        async ({ source }) => {
            const file = 'migrations/1_run.sql';
            const fingerprint = 'public.run(int4)';
            await using sandbox = await createGitSandbox({
                'gspot.toml': buildSandboxSettings(['postgres'], { level }),
                [file]: source,
            });
            const { report } = await runSandboxChecks(sandbox.path, {
                only: ['postgres/definer-search-path', 'postgres/grants'],
            });
            expect(report.checks).toHaveLength(2);
            expect(report.checks.find(({ check }) => check === 'postgres/definer-search-path')).toMatchObject({
                status: 'failed',
                fileCount: 1,
                findings: [
                    { file, line: 2, rule: 'search-path', fingerprint },
                    { file, line: 1, rule: 'definer-reason', fingerprint },
                ],
            });
            expect(report.checks.find(({ check }) => check === 'postgres/grants')).toMatchObject({
                status: 'failed',
                fileCount: 1,
                findings: [{ file, line: 1, rule: 'public-execute', fingerprint }],
            });
        },
    );
}
