import { test, expect } from 'bun:test';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { GRANT_ORDER_CASES, GRANT_ORDER_PASSES } from '#tests/config/configurations/database/layout.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all' });

test.each([...GRANT_ORDER_PASSES])('grant-order passes $name', async ({ migrations }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        ...Object.fromEntries(migrations.map((sql, index) => [`migrations/${String(index + 1)}_change.sql`, sql])),
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/grant-order')).toStrictEqual([]);
});

test.each([...GRANT_ORDER_CASES])('grant-order reports $name', async ({ migrations, findings: expected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': SETTINGS,
        ...Object.fromEntries(migrations.map((sql, index) => [`migrations/${String(index + 1)}_change.sql`, sql])),
    });
    const last = migrations.at(-1) ?? '';
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grant-order');
    expect(findings.map(({ file, rule, line }) => ({ file, rule, line }))).toStrictEqual(
        expected.map(({ rule, text }) => ({
            file: `migrations/${String(migrations.length)}_change.sql`,
            rule,
            line: last.split('\n').findIndex((line) => line.includes(text)) + 1,
        })),
    );
});
