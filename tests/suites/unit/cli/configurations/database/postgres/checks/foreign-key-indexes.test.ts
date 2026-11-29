import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { COMPOSITE_INDEX_CASES } from '#tests/config/configurations/database/postgres/migrations.ts';

test.each([...COMPOSITE_INDEX_CASES])(
    'a composite foreign key with index ($columns) reports $expected',
    async ({ columns, expected }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
            'migrations/1_orders.sql':
                'CREATE TABLE orders (tenant_id int, user_id int, id int, FOREIGN KEY (tenant_id, user_id) REFERENCES users (tenant_id, user_id));\n' +
                `CREATE INDEX orders_lookup ON orders (${columns});\n`,
        });
        const findings = await runSandboxCheck(sandbox.path, 'postgres/foreign-key-indexes');
        expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual(
            expected.map((rule) => ({ file: 'migrations/1_orders.sql', rule })),
        );
        expect(findings.map(({ message }) => message)).toStrictEqual(
            expected.map(() => expect.stringContaining('public.orders (tenant_id, user_id)') as string),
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
            message: expect.stringContaining('public.members (team_id)') as string,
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
            message: expect.stringContaining('public.members (team_id)') as string,
        }),
    ]);
});
