import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { DECLARATION_PASSES, DECLARATION_REPORTS } from '#tests/config/configurations/database/functions.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all' });

test.each([...DECLARATION_REPORTS])('function-declarations reports $name', async ({ sql, rules }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, 'migrations/1_change.sql': sql });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/function-declarations');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual(
        rules.map((rule) => ({ file: 'migrations/1_change.sql', line: 1, rule })),
    );
});

test.each([...DECLARATION_PASSES])('function-declarations passes $name', async ({ migrations }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        ...Object.fromEntries(migrations.map((sql, index) => [`migrations/${String(index + 1)}_change.sql`, sql])),
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/function-declarations')).toStrictEqual([]);
});
