import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { CHANGE_MIGRATION_PATH } from '#tests/config/configurations/database/postgres/migrations.ts';

import {
    COMMENT_LAYOUT_CASES,
    COMMENT_LAYOUT_PASSES,
} from '#tests/config/configurations/database/postgres/comments.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all', tables: '[postgres]\ncomment_width = 40\n' });

test.each([...COMMENT_LAYOUT_CASES])('comment-layout reports and fixes $name', async ({ sql, rules, fixed }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [CHANGE_MIGRATION_PATH]: sql });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/comment-layout');
    expect(findings.map(({ rule, fixable }) => ({ rule, fixable }))).toStrictEqual(
        rules.map((rule) => ({ rule, fixable: true })),
    );
    const result = await runSandboxChecks(sandbox.path, { only: ['postgres/comment-layout'], fix: true });
    expect(result.fixes?.results).toMatchObject([{ status: 'changed', changed: [CHANGE_MIGRATION_PATH] }]);
    expect(await readFile(join(sandbox.path, CHANGE_MIGRATION_PATH), 'utf8')).toBe(fixed);
    expect(await runSandboxCheck(sandbox.path, 'postgres/comment-layout')).toStrictEqual([]);
});

test.each([...COMMENT_LAYOUT_PASSES])('comment-layout passes and keeps $name', async ({ sql }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [CHANGE_MIGRATION_PATH]: sql });
    expect(await runSandboxCheck(sandbox.path, 'postgres/comment-layout')).toStrictEqual([]);
    const result = await runSandboxChecks(sandbox.path, { only: ['postgres/comment-layout'], fix: true });
    expect(result.fixes?.results).toMatchObject([{ status: 'unchanged' }]);
    expect(await readFile(join(sandbox.path, CHANGE_MIGRATION_PATH), 'utf8')).toBe(sql);
});

test('comment-layout reads the print width of SQL files without postgres.comment_width', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all', tables: '[format]\nprint_width = 80\n' }),
        [CHANGE_MIGRATION_PATH]: COMMENT_LAYOUT_CASES[0].sql,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/comment-layout')).toStrictEqual([]);
});
