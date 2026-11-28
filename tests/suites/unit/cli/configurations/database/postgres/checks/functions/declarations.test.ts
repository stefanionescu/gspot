import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { LABEL_FUNCTION_SQL, DECLARATION_PASSES } from '#tests/config/configurations/database/functions.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all' });

test('function-declarations reports a function without search_path and without volatility', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        'migrations/1_label.sql': LABEL_FUNCTION_SQL,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/function-declarations');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: 'migrations/1_label.sql', line: 1, rule: 'search-path' },
        { file: 'migrations/1_label.sql', line: 1, rule: 'volatility' },
    ]);
});

test.each([...DECLARATION_PASSES])('function-declarations passes $name', async ({ migrations }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        ...Object.fromEntries(migrations.map((sql, index) => [`migrations/${String(index + 1)}_change.sql`, sql])),
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/function-declarations')).toStrictEqual([]);
});
