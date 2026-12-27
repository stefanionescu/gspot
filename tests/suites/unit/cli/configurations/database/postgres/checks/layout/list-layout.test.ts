import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';

import {
    JSON_CALL_CASES,
    JSON_CALL_PASSES,
    NESTED_JSON_CALLS,
} from '#tests/config/configurations/database/postgres/json-calls.ts';
import {
    LIST_LAYOUT_CASES,
    LIST_LAYOUT_PASSES,
    LIST_LAYOUT_KEPT_SQL,
} from '#tests/config/configurations/database/postgres/lists.ts';

const SETTINGS = buildSandboxSettings(['postgres'], {
    level: 'all',
    tables: '[format]\nprint_width = 60\nindent_style = "space"\nindent_width = 4\n',
});
const MIGRATION = 'migrations/1_change.sql';

test.each([...LIST_LAYOUT_CASES, ...JSON_CALL_CASES])(
    'list-layout reports and fixes $name',
    async ({ sql, lines, fixed }) => {
        await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [MIGRATION]: sql });
        const findings = await runSandboxCheck(sandbox.path, 'postgres/list-layout');
        expect(findings.map(({ line, rule, fixable }) => ({ line, rule, fixable }))).toStrictEqual(
            lines.map((line) => ({ line, rule: 'list-layout', fixable: true })),
        );
        const result = await runSandboxChecks(sandbox.path, { only: ['postgres/list-layout'], fix: true });
        expect(result.fixes?.results).toMatchObject([{ status: 'changed', changed: [MIGRATION] }]);
        expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(fixed);
        expect(await runSandboxCheck(sandbox.path, 'postgres/list-layout')).toStrictEqual([]);
        const rerun = await runSandboxChecks(sandbox.path, { only: ['postgres/list-layout'], fix: true });
        expect(rerun.fixes?.results).toMatchObject([{ status: 'unchanged' }]);
    },
);

test.each([...LIST_LAYOUT_PASSES, ...JSON_CALL_PASSES])('list-layout passes $name', async ({ sql }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [MIGRATION]: sql });
    expect(await runSandboxCheck(sandbox.path, 'postgres/list-layout')).toStrictEqual([]);
});

test('list-layout reads the print width of a format override for SQL files', async () => {
    const tables = `[format]\nprint_width = 60\n\n[[format.override]]\npaths = ["**/*.sql", "**/*.pgsql", "**/*.psql"]\nprint_width = 100\n`;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all', tables }),
        [MIGRATION]: LIST_LAYOUT_CASES[1].sql,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/list-layout')).toStrictEqual([]);
});

test.each([...NESTED_JSON_CALLS])('list-layout joins $name in one fix', async ({ sql, fixed }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[format]\nprint_width = 120\nindent_style = "space"\nindent_width = 4\n',
        }),
        [MIGRATION]: sql,
    });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/list-layout');
    expect(findings.map(({ line }) => line)).toStrictEqual([1]);
    await runSandboxChecks(sandbox.path, { only: ['postgres/list-layout'], fix: true });
    expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(fixed);
    const rerun = await runSandboxChecks(sandbox.path, { only: ['postgres/list-layout'], fix: true });
    expect(rerun.fixes?.results).toMatchObject([{ status: 'unchanged' }]);
});

test.each([
    {
        name: 'a frozen migration',
        tables: '[format]\nprint_width = 60\n\n[postgres]\nfrozen_through = "1"\n',
        reported: 0,
    },
    {
        // The check reports each list, and the run drops the findings by the ignore record.
        name: 'a migration that an ignore record exempts from its rule',
        reported: 3,
        tables: `[format]\nprint_width = 60\n\n[[ignore]]\ncheck = "postgres/list-layout"\nrule = "list-layout"\npaths = ["${MIGRATION}"]\nreason = "Hand laid out."\n`,
    },
])('list-layout leaves $name as it is', async ({ tables, reported }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all', tables }),
        [MIGRATION]: LIST_LAYOUT_KEPT_SQL,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/list-layout')).toHaveLength(reported);
    const result = await runSandboxChecks(sandbox.path, { only: ['postgres/list-layout'], fix: true });
    expect(result.fixes?.results).toMatchObject([{ status: 'unchanged' }]);
    expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(LIST_LAYOUT_KEPT_SQL);
});
