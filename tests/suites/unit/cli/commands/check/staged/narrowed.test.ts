import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { rm, writeFile, appendFile } from 'node:fs/promises';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { commitAll, runGitStep, writeIndexEntries } from '#tests/setup/system/git.ts';
import { UNREAD_ARGUMENT_SCRIPTS, ARGUMENT_READING_LIBRARY } from '#tests/config/commands/check.ts';

const CHECKS = 'docs/missing-paths,bash/unread-arguments';

async function listStagedFindings(root: string, paths: string[]): Promise<string[]> {
    runGitStep(root, ['add', ...paths]);
    const output = await runGspot(root, ['check', '--staged', '--only', CHECKS, '--json']);
    const run = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };
    return run.report.checks.flatMap(({ findings }) => findings.map(({ file }) => file)).toSorted(compareText);
}

test('a commit reports an old finding only in a file that it stages or a change that causes it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs', 'bash'], { level: 'basic' }),
        'README.md': '# Example\n\nRead `src/missing.ts`.\n',
        'notes.txt': 'first\n',
        ...UNREAD_ARGUMENT_SCRIPTS,
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFiles(sandbox.path));
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'notes.txt'), 'second\n');
    expect(await listStagedFindings(sandbox.path, ['notes.txt'])).toStrictEqual([]);
    await appendFile(join(sandbox.path, 'scripts/run.sh'), 'say two\n');
    expect(await listStagedFindings(sandbox.path, ['scripts/run.sh'])).toStrictEqual(['scripts/lib.sh']);
    runGitStep(sandbox.path, ['reset', '--quiet']);
    await appendFile(join(sandbox.path, 'README.md'), '\nMore.\n');
    expect(await listStagedFindings(sandbox.path, ['README.md'])).toStrictEqual(['README.md']);
});

test('a fix that the commit leaves out does not hide a finding of the staged change', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs', 'bash'], { level: 'basic' }),
        ...UNREAD_ARGUMENT_SCRIPTS,
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFiles(sandbox.path));
    commitAll(sandbox.path);
    await appendFile(join(sandbox.path, 'scripts/run.sh'), 'say two\n');
    await createFileTree(sandbox.path, ARGUMENT_READING_LIBRARY);
    expect(await listStagedFindings(sandbox.path, ['scripts/run.sh'])).toStrictEqual(['scripts/lib.sh']);
});

test('an unstaged deletion of a file whose name is not UTF-8 makes a staged check run in a copy', async () => {
    const check = {
        id: 'project/writes',
        command: [
            process.execPath,
            join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts'),
            '--write',
            'created.txt=written',
        ],
        paths: ['notes.txt'],
        stage: 'commit',
    };
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: stringify({ command_check: [check] }) }),
        'notes.txt': 'first\n',
    });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'notes.txt'), 'second\n');
    runGitStep(sandbox.path, ['add', 'notes.txt']);
    // Only the index holds this name, so Git reports the missing file as an unstaged deletion.
    writeIndexEntries(sandbox.path, 'notes.txt', String.raw`"notes-\377.txt"`, [0]);
    const result = await runGspot(sandbox.path, ['check', '--staged', '--only', 'project/writes', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(existsSync(join(sandbox.path, 'created.txt'))).toBe(false);
});

test('a staged deletion of .mise/tasks/lint reports the document that names its task', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs', 'bash'], { level: 'basic' }),
        'README.md': '# Example\n\nRun `mise run lint`.\n',
        'mise.toml': '[tasks.test]\nrun = "true"\n',
        '.mise/tasks/lint': '#!/usr/bin/env bash\n',
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFiles(sandbox.path));
    commitAll(sandbox.path);
    await rm(join(sandbox.path, '.mise/tasks/lint'));
    expect(await listStagedFindings(sandbox.path, ['.mise/tasks/lint'])).toStrictEqual(['README.md']);
});
