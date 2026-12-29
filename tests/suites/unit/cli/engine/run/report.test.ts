import { test, expect } from 'bun:test';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { buildEmptyRunReport } from '#cli/engine/run/report.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('a check that one scope runs and another skips does not count as skipped', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['markdown'], { scopes: [{ path: 'app' }] }),
        'README.md': '# Readme\n',
        'app/source.ts': 'export const value = 1;\n',
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: ['markdown/fences'], verbose: true });
    expect(report.checks.map(({ scope, status }) => [scope, status])).toStrictEqual([
        ['', 'passed'],
        ['app', 'skipped'],
    ]);
    expect(report.skippedCount).toStrictEqual({});
});

test('a check that every scope skips counts once', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['markdown'], { scopes: [{ path: 'app' }] }),
        'source.ts': 'export const value = 1;\n',
        'app/source.ts': 'export const value = 1;\n',
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: ['markdown/fences'] });
    expect(report.skippedCount).toStrictEqual({ 'no-files': 1 });
});

test('a run names a package.json that does not parse, which gives the run no dependencies', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { scopes: [{ path: 'packages/web' }] }),
        'packages/web/package.json': '{"dependencies":{"react":19}}',
    });
    const { report } = await runSandboxChecks(sandbox.path, { only: ['docs/missing-paths'] });
    expect(report.checks).toMatchObject([{ check: 'docs/missing-paths', scope: '', status: 'passed', findings: [] }]);
    expect(report.notes).toContain('packages/web/package.json does not parse, so gspot read no dependencies from it.');
});

test.each([
    { stage: 'all', expected: ['commit', 'push'] },
    { stage: 'commit', expected: ['commit'] },
    { stage: 'push', expected: ['push'] },
    { stage: 'message', expected: ['message'] },
    { stage: 'manual', expected: ['manual'] },
] as const)('the $stage report names the stages that run', ({ stage, expected }) => {
    const report = buildEmptyRunReport(stage, new Date(), []);
    expect(report.stages).toStrictEqual([...expected]);
});
