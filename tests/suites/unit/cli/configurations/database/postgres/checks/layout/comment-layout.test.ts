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
    COMMENT_LAYOUT_CASES,
    COMMENT_LAYOUT_PASSES,
} from '#tests/config/configurations/database/postgres/comments.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all', tables: '[postgres]\ncomment_width = 40\n' });
const MIGRATION = 'migrations/1_change.sql';

test.each([...COMMENT_LAYOUT_CASES])('comment-layout reports and fixes $name', async ({ sql, rules, fixed }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [MIGRATION]: sql });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/comment-layout');
    expect(findings.map(({ rule, fixable }) => ({ rule, fixable }))).toStrictEqual(
        rules.map((rule) => ({ rule, fixable: true })),
    );
    const options = buildRunOptions({ only: ['postgres/comment-layout'] });
    const run = await runChecks(await openSession(sandbox.path), { ...options, fix: true });
    expect(run.fixes?.results).toMatchObject([{ status: 'changed', changed: [MIGRATION] }]);
    expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(fixed);
    expect(await runSandboxCheck(sandbox.path, 'postgres/comment-layout')).toStrictEqual([]);
});

test.each([...COMMENT_LAYOUT_PASSES])('comment-layout passes and keeps $name', async ({ sql }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [MIGRATION]: sql });
    expect(await runSandboxCheck(sandbox.path, 'postgres/comment-layout')).toStrictEqual([]);
    const options = buildRunOptions({ only: ['postgres/comment-layout'] });
    const run = await runChecks(await openSession(sandbox.path), { ...options, fix: true });
    expect(run.fixes?.results).toMatchObject([{ status: 'unchanged' }]);
    expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(sql);
});

test('comment-layout reads the print width of SQL files without postgres.comment_width', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { level: 'all', tables: '[format]\nprint_width = 80\n' }),
        [MIGRATION]: COMMENT_LAYOUT_CASES[0].sql,
    });
    expect(await runSandboxCheck(sandbox.path, 'postgres/comment-layout')).toStrictEqual([]);
});
