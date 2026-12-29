import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { existsSync, realpathSync } from 'node:fs';
import { testdir, createFileTree } from 'testdirs';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { compareText } from '#cli/system/text/order.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { rm, writeFile, appendFile } from 'node:fs/promises';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SQL_FILES, SQL_FAILURES } from '#tests/config/setup/sandboxes.ts';
import { FAKE_TOOL, readCallRecords } from '#tests/setup/system/programs.ts';
import { commitAll, runGitStep, writeIndexEntries } from '#tests/setup/system/git.ts';
import { runGspot, parseRunResult, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { createSqlSandbox, createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { STAGED_SQL_CHANGES, UNREAD_ARGUMENT_SCRIPTS, ARGUMENT_READING_LIBRARY } from '#tests/config/commands/check.ts';

const CHECKS = 'docs/missing-paths,bash/unread-arguments';

async function listStagedFindings(root: string, paths: string[]): Promise<string[]> {
    runGitStep(root, ['add', ...paths]);
    const run = parseRunResult(await runGspot(root, ['check', '--staged', '--only', CHECKS, '--json']));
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
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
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
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    commitAll(sandbox.path);
    await appendFile(join(sandbox.path, 'scripts/run.sh'), 'say two\n');
    await createFileTree(sandbox.path, ARGUMENT_READING_LIBRARY);
    expect(await listStagedFindings(sandbox.path, ['scripts/run.sh'])).toStrictEqual(['scripts/lib.sh']);
});

test('an unstaged deletion of a file whose name is not UTF-8 makes a staged check run in a copy', async () => {
    await using records = await testdir();
    const trace = join(records.path, 'calls');
    const check = {
        id: 'project/writes',
        command: [...FAKE_TOOL, '--record', trace, '--write', 'created.txt=written'],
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
    expect(parsePassingReport(result).checks).toMatchObject([{ check: check.id, scope: '', fileCount: 1 }]);
    const calls = await readCallRecords(trace);
    expect(calls).toHaveLength(1);
    expect(calls[0]!.cwd).not.toBe(realpathSync(sandbox.path));
    expect(existsSync(calls[0]!.cwd)).toBe(false);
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
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    commitAll(sandbox.path);
    await rm(join(sandbox.path, '.mise/tasks/lint'));
    expect(await listStagedFindings(sandbox.path, ['.mise/tasks/lint'])).toStrictEqual(['README.md']);
});

test.each([...SQL_FAILURES])(
    'a repair outside the index cannot hide a staged $check failure',
    async ({ check, file, text, line, column, rule }) => {
        await using sandbox = await createSqlSandbox();
        const command = ['check', '--staged', '--only', check, '--json'];
        const path = join(sandbox.path, file);
        await writeFile(path, text);
        runGitStep(sandbox.path, ['add', file]);
        await writeFile(path, SQL_FILES[file]);
        const failed = parseRunResult(await runGspot(sandbox.path, command));
        expect(failed.code).toBe(1);
        expect(failed.report.checks).toMatchObject([
            { check, scope: '', status: 'failed', findings: [{ file, line, column, rule }] },
        ]);
        await appendFile(path, '\n');
        runGitStep(sandbox.path, ['add', file]);
        await writeFile(path, text);
        const passed = parsePassingReport(await runGspot(sandbox.path, command));
        expect(passed.checks).toMatchObject([{ check, scope: '', status: 'passed', findings: [] }]);
    },
);

test.each([...STAGED_SQL_CHANGES])(
    '$change keeps the unchanged staged caller visible to $check',
    async ({ check, commandArguments, path, finding, site }) => {
        await using sandbox = await createSqlSandbox();
        runGitStep(sandbox.path, [...commandArguments]);
        await writeFile(join(sandbox.path, path), SQL_FILES[path]);
        const failed = parseRunResult(await runGspot(sandbox.path, ['check', '--staged', '--only', check, '--json']));
        expect(failed.code).toBe(1);
        expect(failed.report.checks).toMatchObject([{ check, scope: '', status: 'failed', findings: [finding] }]);
        expect(failed.report.checks[0]!.findings[0]!.message).toContain(site);
    },
);
