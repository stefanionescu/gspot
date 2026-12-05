import { join } from 'node:path';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { stringify } from '@decimalturn/toml-patch';
import { compareText } from '#cli/system/text/order.ts';
import { rm, writeFile, appendFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { buildProgramCommand } from '#tests/setup/system/programs.ts';
import { applyGeneratedFiles } from '#tests/setup/sandboxes/changes.ts';
import { runGspot, parseCheckReport } from '#tests/setup/cli/commands.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { commitAll, runGitStep, stageQuotedPath } from '#tests/setup/system/git.ts';
import { UNREAD_ARGUMENT_SCRIPTS, ARGUMENT_READING_LIBRARY } from '#tests/config/commands/check.ts';

const CHECKS = 'docs/missing-paths,bash/unread-arguments';

async function listStagedFindings(root: string, paths: string[]): Promise<string[]> {
    runGitStep(root, ['add', ...paths]);
    const run = parseCheckReport(await runGspot(root, ['check', '--staged', '--only', CHECKS, '--json']));
    return run.report.checks.flatMap(({ findings }) => findings.map(({ file }) => file)).toSorted(compareText);
}

test('a commit reports an old finding only in a file that it stages or a change that causes it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs', 'bash'], { level: 'basic' }),
        'README.md': '# Example\n\nRead `src/missing.ts`.\n',
        'notes.txt': 'first\n',
        ...UNREAD_ARGUMENT_SCRIPTS,
    });
    await applyGeneratedFiles(sandbox.path);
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
    await applyGeneratedFiles(sandbox.path);
    commitAll(sandbox.path);
    await appendFile(join(sandbox.path, 'scripts/run.sh'), 'say two\n');
    await createFileTree(sandbox.path, ARGUMENT_READING_LIBRARY);
    expect(await listStagedFindings(sandbox.path, ['scripts/run.sh'])).toStrictEqual(['scripts/lib.sh']);
});

test('an unstaged deletion of a file whose name is not UTF-8 makes a staged check run in a copy', async () => {
    const check = {
        id: 'project/writes',
        command: buildProgramCommand('fakes/tool', '--write', 'created.txt=written'),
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
    // macOS and Windows refuse a file name that is not UTF-8, so only the index holds the name, and Git reports the
    // missing file as an unstaged deletion.
    stageQuotedPath(sandbox.path, 'notes.txt', String.raw`"notes-\377.txt"`);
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
    await applyGeneratedFiles(sandbox.path);
    commitAll(sandbox.path);
    await rm(join(sandbox.path, '.mise/tasks/lint'));
    expect(await listStagedFindings(sandbox.path, ['.mise/tasks/lint'])).toStrictEqual(['README.md']);
});
