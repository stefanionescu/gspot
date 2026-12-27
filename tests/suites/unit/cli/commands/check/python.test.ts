import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { unlink, writeFile } from 'node:fs/promises';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test.each(
    [['--staged'], ['--base', 'HEAD'], ['requirements.txt', 'install.sh', 'Dockerfile']].map((selection) => ({
        selection,
    })),
)('a locked Python project checks changed inputs with $selection', async ({ selection }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], { level: 'all' }),
        'uv.lock': 'version = 1\n',
        'script.py': 'value = 3\n',
    });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'requirements.txt'), 'requests\n');
    await writeFile(join(sandbox.path, 'install.sh'), '# pip install requests\r\npip install requests\r\n');
    await writeFile(join(sandbox.path, 'Dockerfile'), 'RUN pip install requests\n');
    runGitStep(sandbox.path, ['add', '.']);
    const check = 'python/pip-installs';
    const output = await runGspot(sandbox.path, ['check', '--only', check, '--json', ...selection]);
    expect(output.code, output.stdout + output.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    expect(report.checks).toMatchObject([
        {
            check,
            scope: '',
            status: 'failed',
            fileCount: 3,
            findings: [
                { file: 'requirements.txt', line: 1, rule: 'requirements-file' },
                { file: 'Dockerfile', line: 1, rule: 'pip-install' },
                { file: 'install.sh', line: 2, rule: 'pip-install' },
            ],
        },
    ]);
});

test.each(['requirements.txt', 'uv.lock'])('a staged deletion of %s reevaluates the Python lock', async (path) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], { level: 'all' }),
        'uv.lock': 'version = 1\n',
        'requirements.txt': 'requests\n',
    });
    commitAll(sandbox.path);
    await unlink(join(sandbox.path, path));
    runGitStep(sandbox.path, ['add', '-u']);
    const check = 'python/pip-installs';
    const result = await runGspot(sandbox.path, ['check', '--only', check, '--staged', '--json', '--verbose']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    const { checks } = runReportSchema.parse(JSON.parse(result.stdout));
    const row = { check, scope: '', fileCount: 1, findings: [] };
    if (path === 'uv.lock')
        expect(checks).toMatchObject([{ ...row, status: 'skipped', note: expect.stringContaining('lock') as string }]);
    else expect(checks).toMatchObject([{ ...row, status: 'passed' }]);
});
