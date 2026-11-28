import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { STATEMENT_LAYOUT_CASES, STATEMENT_LAYOUT_PASSES } from '#tests/config/configurations/database/statements.ts';

const SETTINGS = buildSandboxSettings(['postgres'], { level: 'all' });
const MIGRATION = 'migrations/1_change.sql';

test.each([...STATEMENT_LAYOUT_CASES])('statement-layout reports and fixes $name', async ({ sql, rule, fixed }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [MIGRATION]: sql });
    const findings = await runSandboxCheck(sandbox.path, 'postgres/statement-layout');
    expect(findings.length).toBeGreaterThan(0);
    expect(findings.every((finding) => finding.rule === rule && finding.fixable)).toBe(true);
    const options = buildRunOptions({ only: ['postgres/statement-layout'] });
    const run = await runChecks(await openSession(sandbox.path), { ...options, fix: true });
    expect(run.fixes?.results).toMatchObject([{ status: 'changed', changed: [MIGRATION] }]);
    expect(await readFile(join(sandbox.path, MIGRATION), 'utf8')).toBe(fixed);
    expect(await runSandboxCheck(sandbox.path, 'postgres/statement-layout')).toStrictEqual([]);
});

test.each([...STATEMENT_LAYOUT_PASSES])('statement-layout passes $name', async ({ sql }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': SETTINGS, [MIGRATION]: sql });
    expect(await runSandboxCheck(sandbox.path, 'postgres/statement-layout')).toStrictEqual([]);
});
