import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { CHANGE_MIGRATION_PATH } from '#tests/config/configurations/database/postgres/migrations.ts';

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
        ...Object.fromEntries(migrations.map((text, index) => [`migrations/${String(index + 1)}_change.sql`, text])),
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/grant-order')).toStrictEqual([]);
});

test.each([...GRANT_ORDER_CASES])('grant-order reports $name', async ({ migrations, findings: expected }) => {
    const files = Object.fromEntries(
        migrations.map((text, index) => [`migrations/${String(index + 1)}_change.sql`, text]),
    );
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, ...files });
    const [file, last] = Object.entries(files).at(-1) ?? ['', ''];
    const findings = await runSandboxCheck(sandbox.path, 'postgres/grant-order');
    expect(findings.map(({ file, rule, line }) => ({ file, rule, line }))).toStrictEqual(
        expected.map(({ rule, text }) => ({
            file,
            rule,
            line: last.split('\n').findIndex((line) => line.includes(text)) + 1,
        })),
    );
});

test('grant-order sorts each run by length with --fix and keeps a comment between runs', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [CHANGE_MIGRATION_PATH]: GRANT_RUNS_SQL });
    const fixed = await runSandboxChecks(sandbox.path, { only: ['postgres/grant-order'], fix: true });
    expect(fixed.fixes?.results).toMatchObject([{ status: 'changed', changed: [CHANGE_MIGRATION_PATH] }]);
    expect(await readFile(join(sandbox.path, CHANGE_MIGRATION_PATH), 'utf8')).toBe(GRANT_RUNS_SORTED_SQL);
    expect(await runSandboxCheck(sandbox.path, 'postgres/grant-order')).toStrictEqual([]);
});

test('grant-order leaves a frozen migration as it is with --fix', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[postgres]\nfrozen_through = "1"\n',
        }),
        [CHANGE_MIGRATION_PATH]: GRANT_RUNS_SQL,
    });
    const fixed = await runSandboxChecks(sandbox.path, { only: ['postgres/grant-order'], fix: true });
    expect(fixed.fixes?.results).toMatchObject([{ status: 'unchanged', changed: [] }]);
    expect(await readFile(join(sandbox.path, CHANGE_MIGRATION_PATH), 'utf8')).toBe(GRANT_RUNS_SQL);
});
