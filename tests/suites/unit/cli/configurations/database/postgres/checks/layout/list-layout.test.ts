import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { LIST_LAYOUT_CASES, LIST_LAYOUT_PASSES } from '#tests/config/configurations/database/layout.ts';

const SETTINGS = buildSandboxSettings(['postgres'], {
    level: 'all',
    tables: '[format]\nprint_width = 60\nindent_style = "space"\nindent_width = 4\n',
});
const MIGRATION = 'migrations/1_change.sql';

test.each([...LIST_LAYOUT_CASES])('list-layout reports and fixes $name', async ({ sql, lines, fixed }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [MIGRATION]: sql });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/list-layout');
    expect(findings.map(({ line, rule, fixable }) => ({ line, rule, fixable }))).toStrictEqual(
        lines.map((line) => ({ line, rule: 'list-layout', fixable: true })),
    );
    const options = buildRunOptions({ only: ['postgres/list-layout'] });
    const run = await runChecks(await openSession(sandbox.path), { ...options, fix: true });
    expect(run.fixes?.results).toMatchObject([{ status: 'changed', changed: [MIGRATION] }]);
    expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(fixed);
    expect(await runSandboxCheck(sandbox.path, 'postgres/list-layout')).toStrictEqual([]);
});

test.each([...LIST_LAYOUT_PASSES])('list-layout passes $name', async ({ sql }) => {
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

test('list-layout leaves a frozen migration as it is', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[format]\nprint_width = 60\n\n[postgres]\nfrozen_through = "1"\n',
        }),
        [MIGRATION]: LIST_LAYOUT_CASES[0].sql,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/list-layout')).toStrictEqual([]);
    const run = await runChecks(await openSession(sandbox.path), {
        ...buildRunOptions({ only: ['postgres/list-layout'] }),
        fix: true,
    });
    expect(run.fixes?.results).toMatchObject([{ status: 'unchanged' }]);
    expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(LIST_LAYOUT_CASES[0].sql);
});

test('list-layout leaves a list alone in a migration that an ignore record exempts from its rule', async () => {
    const ignore = `[[ignore]]\ncheck = "postgres/list-layout"\nrule = "list-layout"\npaths = ["${MIGRATION}"]\nreason = "Hand laid out."\n`;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: `[format]\nprint_width = 60\n\n${ignore}`,
        }),
        [MIGRATION]: LIST_LAYOUT_CASES[0].sql,
    });
    const run = await runChecks(await openSession(sandbox.path), {
        ...buildRunOptions({ only: ['postgres/list-layout'] }),
        fix: true,
    });
    expect(run.fixes?.results).toMatchObject([{ status: 'unchanged' }]);
    expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(LIST_LAYOUT_CASES[0].sql);
});
