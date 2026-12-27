import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { SQL_MIGRATION } from '#tests/config/configurations/language/sql/sqlfluff.ts';
import { KEYWORD_CASES, KEYWORD_PASSES } from '#tests/config/configurations/language/sql/keywords.ts';

test.each([...KEYWORD_CASES])('sql/keywords reports and fixes $name', async ({ sql, rules, fixed }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
        [SQL_MIGRATION]: sql,
    });
    const findings = await runSandboxCheck(sandbox.path, 'sql/keywords');
    expect(
        Object.fromEntries(
            Map.groupBy(findings, ({ rule = '' }) => rule)
                .entries()
                .map(([rule, found]) => [rule, found.length]),
        ),
    ).toStrictEqual(rules);
    const result = await runSandboxChecks(sandbox.path, { only: ['sql/keywords'], fix: true });
    expect(result.fixes?.results).toMatchObject([{ status: 'changed', changed: [SQL_MIGRATION] }]);
    expect(await readFile(join(sandbox.path, SQL_MIGRATION), 'utf8')).toBe(fixed);
    expect(await runSandboxCheck(sandbox.path, 'sql/keywords')).toStrictEqual([]);
});

test.each([...KEYWORD_PASSES])('sql/keywords passes $name', async ({ sql }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
        [SQL_MIGRATION]: sql,
    });
    expect(await runSandboxCheck(sandbox.path, 'sql/keywords')).toStrictEqual([]);
});

test('sql/keywords skips a scope without the postgres dialect, with a note that names sql.dialect', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['sql']),
        [SQL_MIGRATION]: KEYWORD_CASES[1].sql,
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: ['sql/keywords'] });
    expect(report.checks).toMatchObject([
        { check: 'sql/keywords', status: 'skipped', note: expect.stringContaining('sql.dialect') as string },
    ]);
});
