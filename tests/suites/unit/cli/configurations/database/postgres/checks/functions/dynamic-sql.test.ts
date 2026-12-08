import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { DYNAMIC_SQL_CASES, DYNAMIC_SQL_FINDING } from '#tests/config/configurations/database/postgres/dynamic-sql.ts';

test.each([...DYNAMIC_SQL_CASES])('dynamic-sql with $name reports it: $reported', async ({ reported, statement }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/1_purge.sql': `CREATE FUNCTION app.purge(p_table text) RETURNS SETOF integer LANGUAGE plpgsql AS $$
BEGIN
    ${statement}
END $$;
`,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/dynamic-sql');
    expect(
        findings.map(({ line, rule, fingerprint, message }) => ({ line, rule, fingerprint, message })),
    ).toStrictEqual(reported ? [{ line: 3, rule: 'dynamic-sql', ...DYNAMIC_SQL_FINDING }] : []);
});

test('dynamic-sql reports a function in a frozen migration, which a new migration can replace', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables: '[postgres]\nfrozen_through = "1"\n' }),
        'migrations/1_purge.sql': `CREATE FUNCTION app.purge(p_table text) RETURNS SETOF integer LANGUAGE plpgsql AS $$
BEGIN
    EXECUTE 'DELETE FROM ' || p_table;
END $$;
`,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/dynamic-sql');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'migrations/1_purge.sql', rule: 'dynamic-sql' },
    ]);
});
