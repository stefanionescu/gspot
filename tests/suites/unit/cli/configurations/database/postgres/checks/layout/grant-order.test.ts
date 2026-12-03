import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    GRANT_RUNS_SQL,
    GRANT_ORDER_CASES,
    GRANT_ORDER_PASSES,
    GRANT_RUNS_SORTED_SQL,
} from '#tests/config/configurations/database/postgres/grant-order.ts';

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

test('grant-order sorts each run by length with --fix and keeps a comment between runs', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, 'migrations/1_change.sql': GRANT_RUNS_SQL });
    const options = buildRunOptions({ only: ['postgres/grant-order'] });
    const fixed = await runChecks(await openSession(sandbox.path), { ...options, fix: true });
    expect(fixed.fixes?.results).toMatchObject([{ status: 'changed', changed: ['migrations/1_change.sql'] }]);
    expect(await readFile(join(sandbox.path, 'migrations/1_change.sql'), 'utf8')).toBe(GRANT_RUNS_SORTED_SQL);
    expect(await runSandboxCheck(sandbox.path, 'postgres/grant-order')).toStrictEqual([]);
});

test('grant-order leaves a frozen migration as it is with --fix', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[postgres]\nfrozen_through = "1"\n',
        }),
        'migrations/1_change.sql': GRANT_RUNS_SQL,
    });
    const options = buildRunOptions({ only: ['postgres/grant-order'] });
    const fixed = await runChecks(await openSession(sandbox.path), { ...options, fix: true });
    expect(fixed.fixes?.results).toMatchObject([{ status: 'unchanged', changed: [] }]);
    expect(await readFile(join(sandbox.path, 'migrations/1_change.sql'), 'utf8')).toBe(GRANT_RUNS_SQL);
});
