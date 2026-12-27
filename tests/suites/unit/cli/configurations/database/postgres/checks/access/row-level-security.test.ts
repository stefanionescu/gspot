import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

import {
    POLICY_EDIT,
    POLICY_SCOPES,
    OPEN_CLAUSE_CASES,
    POLICY_HISTORY_CASES,
} from '#tests/config/configurations/database/postgres/policies.ts';

test('row security reports a table without row level security and passes after the fix', async () => {
    const path = 'migrations/1_tables.sql';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[postgres]\nclient_schemas = ["public"]\n',
        }),
        [path]: `CREATE TABLE private_data (id int);
CREATE TABLE client_data (id int);
ALTER TABLE client_data ENABLE ROW LEVEL SECURITY;
`,
    });

    expect(await runSandboxCheck(sandbox.path, 'postgres/row-level-security')).toMatchObject([
        { check: 'postgres/row-level-security', file: path, line: 1, column: 1, rule: 'row-security' },
    ]);
    await writeFile(
        join(sandbox.path, path),
        `CREATE TABLE private_data (id int);
CREATE TABLE client_data (id int);
ALTER TABLE client_data ENABLE ROW LEVEL SECURITY;
ALTER TABLE private_data ENABLE ROW LEVEL SECURITY;\n`,
    );

    expect(await runSandboxCheck(sandbox.path, 'postgres/row-level-security')).toStrictEqual([]);
});

test.each([
    { tables: '', exposed: [] },
    { tables: '[postgres]\nclient_schemas = []\n', exposed: [] },
    { tables: '[postgres]\nclient_schemas = ["public"]\n', exposed: [1] },
    { tables: '[postgres]\nclient_schemas = ["public","private"]\n', exposed: [1, 2] },
])('only exposure changes with $tables', async ({ tables, exposed }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables }),
        'migrations/1_plans.sql': POLICY_SCOPES,
    });
    const result = await runSandboxChecks(sandbox.path, { only: ['postgres/row-level-security'] });
    expect(result.report.checks).toMatchObject([
        { check: 'postgres/row-level-security', scope: '', status: 'failed', fileCount: 1 },
    ]);
    const findings = result.report.checks.flatMap(({ findings: rows }) => rows);
    expect(findings.filter(({ rule }) => rule === 'row-security').map(({ line }) => line)).toStrictEqual([...exposed]);
    expect(findings.filter(({ rule }) => rule !== 'row-security').map(({ rule, line }) => [line, rule])).toStrictEqual([
        [3, 'policy-without-roles'],
        [3, 'open-policy'],
        [4, 'policy-without-roles'],
        [4, 'open-policy'],
    ]);
});

test.each([...OPEN_CLAUSE_CASES])(
    'a policy with $clause needs a reason for each open clause',
    async ({ clause, positions }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['postgres']),
            'migrations/1_plans.sql': `CREATE POLICY p ON t ${clause};\n`,
        });
        const findings = await runSandboxCheck(sandbox.path, 'postgres/row-level-security');
        expect(findings.map(({ line, column, rule }) => [line, column, rule])).toStrictEqual(
            positions.map(([line, column]) => [line, column, 'open-policy']),
        );
    },
);

test('a change to one clause keeps the original location of the other', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/1_plans.sql': POLICY_EDIT,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/row-level-security');
    expect(findings.map(({ line, column, rule }) => [line, column, rule])).toStrictEqual([
        [2, 5, 'open-policy'],
        [5, 5, 'open-policy'],
    ]);
});

test.each([
    ['CREATE POLICY reader ON teams USING (id = 1);', 'policy-without-roles'],
    ['CREATE POLICY reader ON teams TO authenticated USING (owner = auth.uid());', 'per-row-identity-call'],
    ['CREATE POLICY reader ON teams TO authenticated USING (owner = postgres.auth.uid());', 'per-row-identity-call'],
    [
        "CREATE POLICY reader ON teams TO authenticated WITH CHECK (tenant = current_setting('app.tenant'));",
        'per-row-identity-call',
    ],
    [
        "CREATE POLICY reader ON teams TO authenticated USING (tenant = pg_catalog.current_setting('app.tenant'));",
        'per-row-identity-call',
    ],
    ['CREATE POLICY reader ON teams TO anon USING (true);', 'open-policy'],
    [
        "COMMENT ON TABLE teams IS 'Teams -- every visitor reads them.';\nCREATE POLICY reader ON teams TO anon USING (true);",
        'open-policy',
    ],
    ['/* The catalog is public. */ SELECT 1;\nCREATE POLICY reader ON teams TO anon USING (true);', 'open-policy'],
    ['CREATE VIEW public.team_names AS SELECT 1;', 'view-without-security-invoker'],
    ['CREATE VIEW public.team_names WITH (security_invoker = false) AS SELECT 1;', 'view-without-security-invoker'],
])('row security reports %s as %s', async (statement, rule) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables: '[postgres]\nclient_schemas = ["public"]\n' }),
        'migrations/1_tables.sql': `CREATE TABLE teams (id int);\nALTER TABLE teams ENABLE ROW LEVEL SECURITY;\n${statement}\n`,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/row-level-security');
    expect(findings.map((finding) => finding.rule)).toStrictEqual([rule]);
});

test.each([
    'CREATE POLICY reader ON teams TO authenticated USING (owner = (select auth.uid()));',
    '-- The catalog is public.\nCREATE POLICY reader ON teams TO anon USING (true);',
    `/* The catalog is public,
   so every visitor reads it. */
CREATE POLICY reader ON teams TO anon USING (true);`,
    '-- The catalog is public.\nCREATE POLICY reader ON teams TO anon USING (true)',
    '/* The catalog is public. */ -- Every visitor reads it.\nCREATE POLICY reader ON teams TO anon USING (true);',
    'CREATE POLICY reader ON teams TO anon USING (true); -- The catalog is public.',
    'CREATE VIEW public.team_names WITH (security_invoker = true) AS SELECT 1;',
    'CREATE VIEW public.team_names AS SELECT 1;\nALTER VIEW public.team_names SET (security_invoker = true);',
    `CREATE VIEW public.team_names AS SELECT 1;
ALTER VIEW public.team_names RENAME TO names;
ALTER VIEW public.names SET (security_invoker = true);`,
    'CREATE VIEW private.team_names AS SELECT 1;',
    'CREATE VIEW public.team_names AS SELECT 1;\nDROP VIEW public.team_names;',
    'CREATE VIEW public.team_names AS SELECT 1;\nDROP SCHEMA public CASCADE;',
    'CREATE POLICY reader ON teams USING (id = 1);\nDROP POLICY reader ON teams;',
    `CREATE POLICY reader ON teams TO anon USING (true);
-- The catalog is public.
ALTER POLICY reader ON teams USING (true);`,
])('row security accepts %s', async (statement) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables: '[postgres]\nclient_schemas = ["public"]\n' }),
        'migrations/1_tables.sql': `CREATE TABLE teams (id int);\nALTER TABLE teams ENABLE ROW LEVEL SECURITY;\n${statement}\n`,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/row-level-security')).toStrictEqual([]);
});

test.each([...POLICY_HISTORY_CASES])('row security with $name', async ({ files, findings: expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables: '[postgres]\nclient_schemas = ["public"]\n' }),
        ...files,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/row-level-security');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([...expected]);
});

test('row security reports a policy of a frozen migration until a later migration alters it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            tables: '[postgres]\nclient_schemas = ["public"]\nfrozen_through = "1"\n',
        }),
        'migrations/1_tables.sql': `CREATE TABLE teams (id int);
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
CREATE POLICY reader ON teams USING (id = 1);
`,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/row-level-security');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: 'migrations/1_tables.sql', line: 3, rule: 'policy-without-roles' },
    ]);
    await writeFile(join(sandbox.path, 'migrations/2_roles.sql'), 'ALTER POLICY reader ON teams TO authenticated;\n');
    expect(await runSandboxCheck(sandbox.path, 'postgres/row-level-security')).toStrictEqual([]);
});
