import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { POLICY_RENAMES, POLICY_NAME_CASES } from '#tests/config/configurations/database/postgres/policies.ts';

test.each([...POLICY_NAME_CASES])('policy-names with $name', async ({ sql, reported }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all' }),
        'migrations/1_policies.sql': sql,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/policy-names');
    expect(findings.map(({ line, rule }) => ({ line, rule }))).toStrictEqual(
        reported ? [{ line: 1, rule: 'policy-name' }] : [],
    );
});

test('policy-names skips the frozen migrations', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[postgres]\nfrozen_through = "1"\n',
        }),
        'migrations/1_policies.sql': 'CREATE POLICY reads_orders ON app.orders FOR SELECT TO shopper USING (true);\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/policy-names')).toStrictEqual([]);
});

test('policy-names reports a bad rename after the cutoff even when a later rename corrects it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[postgres]\nfrozen_through = "1"\n',
        }),
        ...POLICY_RENAMES.files,
    });
    const reported = await runSandboxCheck(sandbox.path, 'postgres/policy-names');
    expect(reported.map(({ line, rule }) => ({ line, rule }))).toStrictEqual([...POLICY_RENAMES.findings]);
});
