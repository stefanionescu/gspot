import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { runGspot, parseRunResult } from '#tests/setup/cli/commands.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { REPORTING_CHECK, buildSandboxSettings } from '#tests/setup/cli/settings.ts';

test('--skip repeats, takes commas, and leaves the paths after it as paths', async () => {
    const ids = ['sandbox/one', 'sandbox/two', 'sandbox/three', 'sandbox/kept'];
    const checks = ids.map((id) => ({ ...REPORTING_CHECK, paths: ['*.ts'], id }));
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables: stringify({ command_check: checks }) }),
        'selected.ts': 'selected',
        'other.ts': 'other',
    });
    const result = await runGspot(sandbox.path, [
        'check',
        '--skip',
        'sandbox/one,sandbox/two',
        'selected.ts',
        '--skip',
        'sandbox/three',
        '--json',
    ]);
    const report = parseRunResult(result).report;
    const kept = report.checks.filter(({ check }) => ids.includes(check));
    expect(kept).toMatchObject([{ check: 'sandbox/kept', status: 'failed', findings: [{ message: 'selected.ts' }] }]);
});

test('a selection that --skip empties exits 2', async () => {
    const checks = [
        { ...REPORTING_CHECK, paths: ['*.ts'], id: 'sandbox/commit' },
        { ...REPORTING_CHECK, paths: ['*.ts'], id: 'sandbox/push', stage: 'push' },
    ];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables: stringify({ command_check: checks }) }),
        'selected.ts': 'selected',
    });
    const flags = ['--only', 'sandbox/commit', '--skip', 'sandbox/commit'];
    const refused = await runGspot(sandbox.path, ['check', ...flags]);
    expect(refused).toStrictEqual({
        code: 2,
        stdout: '',
        stderr: '--skip leaves out every check that --only names: sandbox/commit. Change --only or --skip.\n',
    });
    const partial = parseRunResult(
        await runGspot(sandbox.path, ['check', ...flags, '--only', 'sandbox/push', '--json']),
    );
    expect(partial.code).toBe(1);
    expect(partial.report.checks).toMatchObject([
        { check: 'sandbox/push', status: 'failed', findings: [{ message: 'selected.ts' }] },
    ]);
});
