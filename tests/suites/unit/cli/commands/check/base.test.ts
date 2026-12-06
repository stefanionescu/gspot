import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { testdir, createFileTree, type DirectoryJSON } from 'testdirs';
import { SHALLOW_CLONE_HELP } from '#cli/config/repository/revisions.ts';
import { WEAKENING_UNCHANGED_NOTE } from '#cli/config/configurations/gspot.ts';

const FAKE_TOOL = [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts')];
const SETTINGS = stringify({
    configurations: [],
    command_check: [
        {
            id: 'sandbox/paths',
            command: [...FAKE_TOOL, '--line', '{file}', '--exit', '1'],
            paths: ['api/**', 'web/**'],
            stage: 'commit',
            output: { format: 'regex', pattern: '(?<message>.+)' },
        },
    ],
});

/**
Write a repository whose check reports each file it gets, and commit it on `branch`. Return the commit.
*/
async function createCommittedRepository(root: string, branch: string, files: DirectoryJSON): Promise<string> {
    await createFileTree(root, { 'gspot.toml': SETTINGS, ...files });
    runGitStep(root, ['init', '-b', branch]);
    return commitAll(root);
}

test.each([
    { reference: '', note: 'Checked every file: the base ref is empty.' },
    { reference: '0'.repeat(40), note: 'Checked every file: the base is a new branch.' },
])('--base $reference, as CI gives for a new branch, checks every file and says why', async ({ reference, note }) => {
    await using sandbox = await testdir();
    await createCommittedRepository(sandbox.path, 'topic', {
        '.gitignore': `${GSPOT_FOLDER}/\n`,
        'api/source.txt': 'before',
        'web/source.txt': 'before',
    });
    const result = await runGspot(sandbox.path, ['check', '--only', 'sandbox/paths', '--base', reference, '--json']);
    const report = runReportSchema.parse(JSON.parse(result.stdout));
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(report.comparison).toBeNull();
    expect(
        report.checks.flatMap((check) => check.findings.map((finding) => finding.message)).toSorted(compareText),
    ).toStrictEqual(['api/source.txt', 'web/source.txt']);
    expect(report.notes).toContain(note);
});

test('an absent full base hash in a shallow clone checks every file, names the base and the fix, and skips gspot/weakenings', async () => {
    await using sandbox = await testdir();
    const source = join(sandbox.path, 'source');
    const base = await createCommittedRepository(source, 'main', { 'api/source.txt': 'before' });
    await writeFile(join(source, 'api/source.txt'), 'after');
    commitAll(source);
    runGitStep(sandbox.path, ['clone', '--depth=1', pathToFileURL(source).href, 'checkout']);
    const result = await runGspot(join(sandbox.path, 'checkout'), [
        'check',
        '--only',
        'sandbox/paths,gspot/weakenings',
        '--base',
        base,
        '--json',
    ]);
    const report = runReportSchema.parse(JSON.parse(result.stdout));
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const note = report.notes.find((text) => text.includes(base));
    expect(note).toContain(SHALLOW_CLONE_HELP);
    expect(report.checks.find(({ check }) => check === 'gspot/weakenings')).toMatchObject({
        status: 'skipped',
        note: WEAKENING_UNCHANGED_NOTE,
    });
});

test('--base origin/HEAD in a repository that never set it names the fix', async () => {
    await using sandbox = await testdir();
    await createCommittedRepository(sandbox.path, 'main', { 'api/source.txt': 'before' });
    const result = await runGspot(sandbox.path, ['check', '--base', 'origin/HEAD']);
    expect(result.code).toBe(2);
    expect(result.stderr).toContain('git remote set-head origin --auto');
});
