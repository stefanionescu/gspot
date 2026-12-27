import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CLI_BIN, listFindingRows, parsePassingReport } from '#tests/setup/cli/commands.ts';

import {
    LAYOUT_FIXED_SQL,
    LAYOUT_UNFIXED_SQL,
    SQUAWK_SCOPE_SETTINGS,
    UNWRAPPED_MIGRATION_SQL,
    SQUAWK_ROOT_MIGRATION_PATH,
    SQUAWK_CHILD_MIGRATION_PATH,
} from '#tests/config/integration/postgres.ts';

test("Squawk uses each scope's assume_in_transaction setting", async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase'], { tables: SQUAWK_SCOPE_SETTINGS }),
        [SQUAWK_ROOT_MIGRATION_PATH]: UNWRAPPED_MIGRATION_SQL,
        [SQUAWK_CHILD_MIGRATION_PATH]: UNWRAPPED_MIGRATION_SQL,
    });

    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], options);
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'postgres/squawk', '--json'];
    const failed = await spawnCommand(command, options);
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(failed.stdout));
    expect(report.checks).toMatchObject([
        { check: 'postgres/squawk', scope: '', status: 'failed' },
        { check: 'postgres/squawk', scope: 'transactional/child', status: 'passed', findings: [] },
    ]);
    expect(listFindingRows(report)).toStrictEqual([
        { file: SQUAWK_ROOT_MIGRATION_PATH, line: 3, rule: 'prefer-robust-stmts' },
    ]);
    await writeFile(
        join(sandbox.path, SQUAWK_ROOT_MIGRATION_PATH),
        UNWRAPPED_MIGRATION_SQL.replace('ADD COLUMN ', 'ADD COLUMN IF NOT EXISTS '),
    );
    const corrected = await spawnCommand(command, options);
    expect(parsePassingReport(corrected).checks).toMatchObject([
        { check: 'postgres/squawk', scope: '' },
        { check: 'postgres/squawk', scope: 'transactional/child' },
    ]);
});

test('the migration layout fixes write SQL that SQLFluff accepts', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[format]\nprint_width = 140\n\n[postgres]\ncomment_width = 120\n',
        }),
        'migrations/1_layout.sql': LAYOUT_UNFIXED_SQL,
    });
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], options);
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const checks = [
        'postgres/statement-layout',
        'postgres/grant-order',
        'postgres/list-layout',
        'postgres/comment-layout',
        'sql/sqlfluff',
    ];
    const only = ['--only', checks.join(','), '--json'];
    const fixed = await spawnCommand([process.execPath, CLI_BIN, 'check', '--fix', ...only], options);
    const expected = checks.toSorted().map((check) => ({ check, scope: '' }));
    expect(parsePassingReport(fixed).checks).toMatchObject(expected);
    expect(await readFile(join(sandbox.path, 'migrations/1_layout.sql'), 'utf8')).toBe(LAYOUT_FIXED_SQL);
    const checked = await spawnCommand([process.execPath, CLI_BIN, 'check', ...only], options);
    expect(parsePassingReport(checked).checks).toMatchObject(expected);
});
