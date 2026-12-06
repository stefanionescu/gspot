import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

const FAKE_TOOL = [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts')];
const TYPESCRIPT_CHECK = {
    command: [...FAKE_TOOL, '--line', '{file}', '--exit', '1'],
    paths: ['*.ts'],
    stage: 'commit',
    output: { format: 'regex', pattern: '(?<message>.+)' },
};

test('--skip repeats, takes commas, and leaves the paths after it as paths', async () => {
    const ids = ['sandbox/one', 'sandbox/two', 'sandbox/three', 'sandbox/kept'];
    const checks = ids.map((id) => ({ ...TYPESCRIPT_CHECK, id }));
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables: stringify({ command_check: checks }) }),
        'selected.ts': 'selected',
        'other.ts': 'other',
    });
    const output = await runGspot(sandbox.path, [
        'check',
        '--skip',
        'sandbox/one,sandbox/two',
        'selected.ts',
        '--skip',
        'sandbox/three',
        '--json',
    ]);
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    const kept = report.checks.filter(({ check }) => ids.includes(check));
    expect(kept.map(({ check }) => check)).toStrictEqual(['sandbox/kept']);
    expect(kept[0]?.findings.map(({ message }) => message)).toStrictEqual(['selected.ts']);
});

test('a selection that --skip empties exits 2', async () => {
    const checks = [
        { ...TYPESCRIPT_CHECK, id: 'sandbox/commit' },
        { ...TYPESCRIPT_CHECK, id: 'sandbox/push', stage: 'push' },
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
    const partial = await runGspot(sandbox.path, ['check', ...flags, '--only', 'sandbox/push']);
    expect(partial.code, partial.stdout + partial.stderr).toBe(1);
});
