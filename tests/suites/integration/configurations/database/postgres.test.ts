import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { LAYOUT_FIXED_SQL, LAYOUT_UNFIXED_SQL } from '#tests/config/integration/general.ts';
import { spawnGspot, runGspotStep, listFindingRows, parseCheckReport } from '#tests/setup/cli/commands.ts';

const UNWRAPPED_MIGRATION_SQL = `SET lock_timeout = '5s';
SET statement_timeout = '30s';
ALTER TABLE public.teams ADD COLUMN size BIGINT;
`;

const SQUAWK_ROOT_MIGRATION_PATH = 'supabase/migrations/0001_initial.sql';

const SQUAWK_CHILD_MIGRATION_PATH = 'transactional/child/supabase/migrations/0001_initial.sql';

const SQUAWK_SCOPE_SETTINGS = `[postgres]
assume_in_transaction = false
[[scope]]
path = "transactional"

[scope.postgres]
assume_in_transaction = true
[[scope]]
path = "transactional/child"

`;

test("Squawk uses each scope's assume_in_transaction setting", async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase'], { tables: SQUAWK_SCOPE_SETTINGS }),
        [SQUAWK_ROOT_MIGRATION_PATH]: UNWRAPPED_MIGRATION_SQL,
        [SQUAWK_CHILD_MIGRATION_PATH]: UNWRAPPED_MIGRATION_SQL,
    });

    await runGspotStep({ root: sandbox.path, run: spawnGspot }, ['install']);
    const command = ['check', '--only', 'postgres/squawk', '--json'];
    const failed = parseCheckReport(await spawnGspot(sandbox.path, command));
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    expect(listFindingRows(failed.report)).toStrictEqual([
        { file: SQUAWK_ROOT_MIGRATION_PATH, line: 3, rule: 'prefer-robust-stmts' },
    ]);
    await writeFile(
        join(sandbox.path, SQUAWK_ROOT_MIGRATION_PATH),
        UNWRAPPED_MIGRATION_SQL.replace('ADD COLUMN ', 'ADD COLUMN IF NOT EXISTS '),
    );
    const corrected = await spawnGspot(sandbox.path, command);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
});

test('the migration layout fixes write SQL that SQLFluff accepts', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], {
            level: 'all',
            tables: '[format]\nprint_width = 140\n\n[postgres]\ncomment_width = 120\n',
        }),
        'migrations/1_layout.sql': LAYOUT_UNFIXED_SQL,
    });
    await runGspotStep({ root: sandbox.path, run: spawnGspot }, ['install']);
    const checks = [
        'postgres/statement-layout',
        'postgres/grant-order',
        'postgres/list-layout',
        'postgres/comment-layout',
        'sql/sqlfluff',
    ];
    const only = ['--only', checks.join(','), '--json'];
    await spawnGspot(sandbox.path, ['check', '--fix', ...only]);
    expect(await readFile(join(sandbox.path, 'migrations/1_layout.sql'), 'utf8')).toBe(LAYOUT_FIXED_SQL);
    const checked = await spawnGspot(sandbox.path, ['check', ...only]);
    expect(checked.code, checked.stdout + checked.stderr).toBe(0);
});
