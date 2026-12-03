import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    ORDER_KEYS,
    RENAMED_ORDER_KEYS,
    CASCADE_DROP_CASES,
    COMPOSITE_INDEX_CASES,
} from '#tests/config/configurations/database/postgres/migrations.ts';

test.each([...COMPOSITE_INDEX_CASES])(
    'a composite foreign key after $index reports $expected',
    async ({ index, expected }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
            'migrations/1_orders.sql':
                'CREATE TABLE orders (tenant_id int, user_id int, id int, FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, user_id));\n' +
                `${index}\n`,
        });
        const findings = await runSandboxCheck(sandbox.path, 'postgres/foreign-key-indexes');
        expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual(
            expected.map((rule) => ({ file: 'migrations/1_orders.sql', rule })),
        );
        expect(findings.map(({ fingerprint }) => fingerprint)).toStrictEqual(
            expected.map(() => 'public.orders.orders_tenant_id_user_id_fkey'),
        );
    },
);

test('foreign-key-indexes reports a foreign key column that no index leads with and passes after an index on it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        'migrations/1_members.sql':
            'CREATE TABLE teams (id bigint PRIMARY KEY);\nCREATE TABLE members (id bigint PRIMARY KEY, team_id bigint REFERENCES teams (id));\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/foreign-key-indexes')).toStrictEqual([
        expect.objectContaining({
            file: 'migrations/1_members.sql',
            line: 2,
            rule: 'foreign-key-index',
            fingerprint: 'public.members.members_team_id_fkey',
        }),
    ]);
    await writeFile(
        join(sandbox.path, 'migrations/2_index.sql'),
        'CREATE INDEX members_team_id ON members (team_id);\n',
    );
    expect(await runSandboxCheck(sandbox.path, 'postgres/foreign-key-indexes')).toStrictEqual([]);
});

test('foreign-key-indexes reports a foreign key that ALTER TABLE ADD CONSTRAINT adds without an index', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        'migrations/1_members.sql':
            'CREATE TABLE teams (id bigint PRIMARY KEY);\nCREATE TABLE members (id bigint PRIMARY KEY, team_id bigint);\n',
        'migrations/2_team.sql':
            'ALTER TABLE members ADD CONSTRAINT members_team_fk FOREIGN KEY (team_id) REFERENCES teams (id);\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/foreign-key-indexes')).toStrictEqual([
        expect.objectContaining({
            file: 'migrations/2_team.sql',
            line: 1,
            rule: 'foreign-key-index',
            fingerprint: 'public.members.members_team_fk',
        }),
    ]);
});

test('two foreign keys of one CREATE TABLE report on its line, each with the fingerprint of its constraint', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/1_orders.sql': ORDER_KEYS.sql,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/foreign-key-indexes')).toMatchObject([...ORDER_KEYS.findings]);
});

test('the fingerprint of a foreign key follows a renamed constraint and a renamed table', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/1_orders.sql': ORDER_KEYS.sql,
        'migrations/2_rename.sql': RENAMED_ORDER_KEYS.sql,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/foreign-key-indexes');
    expect(findings.map(({ fingerprint }) => fingerprint)).toStrictEqual([...RENAMED_ORDER_KEYS.fingerprints]);
});

test.each([...CASCADE_DROP_CASES])('$name', async ({ files, fingerprints }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['postgres']), ...files });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/foreign-key-indexes');
    expect(findings.map(({ fingerprint }) => fingerprint)).toStrictEqual([...fingerprints]);
});
