import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { listFindingRows } from '#tests/setup/cli/commands.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { REQUIREMENTS_FILE_FINDINGS } from '#tests/config/configurations/language/python.ts';

test('a requirements file is reported only in a scope with a lockfile', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], {
            level: 'all',
            scopes: [
                { path: 'locked', configurations: ['python'] },
                { path: 'other', configurations: ['python'] },
            ],
        }),
        'requirements.txt': 'root-dependency\n',
        'locked/uv.lock': 'version = 1\n',
        'locked/requirements.txt': 'duplicated-dependency\n',
        'locked/requirements/dev.txt': 'development-dependency\n',
        'locked/main.py': 'value = 1\n',
        'other/requirements.txt': 'unlocked-dependency\n',
        'other/main.py': 'value = 2\n',
    });

    const { report } = await runSandboxChecks(sandbox.path, { only: ['python/pip-installs'] });
    expect(report.checks).toMatchObject([
        { scope: '', status: 'skipped', cause: 'condition', findings: [] },
        { scope: 'locked', status: 'failed' },
        { scope: 'other', status: 'skipped', cause: 'condition', findings: [] },
    ]);
    expect(listFindingRows(report)).toStrictEqual([...REQUIREMENTS_FILE_FINDINGS]);
});

test('an unmanaged pip install in a shell script or Dockerfile.prod reports its file and rule, and a commented one does not', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python']),
        'uv.lock': 'version = 1\n',
        'install.sh': 'pip install requests\n# pip install requests\n',
        'Dockerfile.prod': 'FROM python:3.13\nRUN pip install requests\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'python/pip-installs');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        {
            file: 'Dockerfile.prod',
            line: 2,
            rule: 'pip-install',
        },
        {
            file: 'install.sh',
            line: 1,
            rule: 'pip-install',
        },
    ]);
    await writeFile(join(sandbox.path, 'install.sh'), 'uv sync\n');
    await writeFile(join(sandbox.path, 'Dockerfile.prod'), 'FROM python:3.13\nRUN uv sync\n');
    expect(await runSandboxCheck(sandbox.path, 'python/pip-installs')).toStrictEqual([]);
});

test.each(['uv.lock', 'poetry.lock', 'pdm.lock'])(
    'a change to %s uses the same scope and leaves exported requirements alone',
    async (lockfile) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['python'], {
                level: 'all',
                scopes: [{ path: 'sibling', configurations: ['python'] }],
            }),
            '.gitattributes': 'requirements.txt linguist-generated\n',
            [lockfile]: 'version = 1\n',
            'requirements.txt': 'requests\n',
            'other.toml': '# pip install requests\n',
            'sibling/install.sh': 'pip install requests\n',
            'sibling/requirements.txt': 'other\n',
        });
        const check = 'python/pip-installs';
        const { report } = await runSandboxChecks(sandbox.path, { only: [check], paths: [lockfile] });
        expect(report.checks).toMatchObject([{ check, status: 'passed', scope: '', fileCount: 1, findings: [] }]);
    },
);
