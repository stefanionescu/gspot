import { join } from 'node:path';
import { test, spyOn, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import * as revision from '#cli/engine/copies/revision.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { chmod, readFile, writeFile } from 'node:fs/promises';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { CLEAN_BASH_SCRIPT } from '#tests/config/setup/languages.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('a staged check with nothing staged prints that and exits 0 without copying the index', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'source.sh': CLEAN_BASH_SCRIPT,
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    commitAll(sandbox.path);
    using copies = spyOn(revision, 'copyRevision');
    const output = await runGspot(sandbox.path, ['check', '--staged', '--json']);
    const checked = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };
    expect(checked.code, checked.stdout + checked.stderr).toBe(0);
    expect(checked.report.checks).toStrictEqual([]);
    expect(checked.report.notes).toStrictEqual(['Nothing is staged.']);
    const printed = await runGspot(sandbox.path, ['check', '--staged']);
    expect({ code: printed.code, stdout: printed.stdout }).toStrictEqual({ code: 0, stdout: 'Nothing is staged.\n' });
    expect(copies).not.toHaveBeenCalled();
});

test.each(['local.txt', 'tsconfig.json'])(
    'a child of a staged check cannot open the untracked file %s',
    async (local) => {
        const command = [
            process.execPath,
            join(REPOSITORY_ROOT, 'tests/setup/programs/checks/staged.ts'),
            '--absent',
            local,
            '--executable',
            'task.sh',
            '--file',
            'data.txt',
            '--bytes',
            '3132',
        ];
        const id = 'project/index';
        const check = { id, command, paths: ['data.txt'], stage: 'commit' };
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([], { tables: stringify({ command_check: [check] }) }),
            'data.txt': '0',
            'other.txt': 'clean',
            'task.sh': '#!/bin/sh\nexit 0\n',
        });
        await chmod(join(sandbox.path, 'task.sh'), 0o755);
        commitAll(sandbox.path);
        await writeFile(join(sandbox.path, 'data.txt'), '12');
        runGitStep(sandbox.path, ['add', 'data.txt']);
        const tree = runGitStep(sandbox.path, ['write-tree']);
        for (const changes of [[], [[local, '{}']], [['other.txt', 'changed']], [['data.txt', '34']]] as const) {
            for (const [file, value] of changes) await writeFile(join(sandbox.path, file), value);
            const result = await runGspot(sandbox.path, ['check', '--staged', '--only', id, '--json']);
            expect(result.code, result.stdout + result.stderr).toBe(0);
            const report = runReportSchema.parse(JSON.parse(result.stdout));
            expect(report.checks).toMatchObject([{ check: id, status: 'passed', fileCount: 1, findings: [] }]);
            expect(runGitStep(sandbox.path, ['write-tree'])).toBe(tree);
        }
        expect(await readFile(join(sandbox.path, local), 'utf8')).toBe('{}');
        expect(await readFile(join(sandbox.path, 'data.txt'), 'utf8')).toBe('34');
    },
);
