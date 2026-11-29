import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { DYNAMIC_SQL_CASES, DYNAMIC_SQL_FUNCTION } from '#tests/config/configurations/database/postgres/functions.ts';

test.each([...DYNAMIC_SQL_CASES])('dynamic-sql with $name reports it: $reported', async ({ reported, statement }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres']),
        'migrations/1_purge.sql': DYNAMIC_SQL_FUNCTION(statement),
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/dynamic-sql');
    expect(findings.map(({ line, rule }) => ({ line, rule }))).toStrictEqual(
        reported ? [{ line: 3, rule: 'dynamic-sql' }] : [],
    );
});

test('dynamic-sql reports a function in a frozen migration, which a new migration can replace', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { tables: '[postgres]\nfrozen_through = "1"\n' }),
        'migrations/1_purge.sql': DYNAMIC_SQL_FUNCTION("EXECUTE 'DELETE FROM ' || p_table;"),
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/dynamic-sql');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'migrations/1_purge.sql', rule: 'dynamic-sql' },
    ]);
});
