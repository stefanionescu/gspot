import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { compareText } from '#cli/system/text/order.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { pushOutputSchema } from '#tests/schemas/setup.ts';
import { FAKE_TOOL } from '#tests/setup/system/programs.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { testdir, createFileTree, type DirectoryJSON } from 'testdirs';
import { SHALLOW_CLONE_HELP } from '#cli/config/repository/revisions.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { WEAKENING_UNCHANGED_NOTE } from '#cli/config/configurations/gspot.ts';
import { APP_RULE_FILES, IMPORT_RULE_TABLE } from '#tests/config/configurations/general/gspot/weakenings.ts';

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

test('a committed import rule removal compares the same previous tip in a base check and pre-push', async () => {
    const check = 'gspot/weakenings';
    const settings = buildSandboxSettings([], { tables: IMPORT_RULE_TABLE });
    await using sandbox = await createGitSandbox({ ...APP_RULE_FILES, 'gspot.toml': settings });
    const base = commitAll(sandbox.path);
    const tables = IMPORT_RULE_TABLE.slice(0, IMPORT_RULE_TABLE.indexOf('[[import_rule]]\nname = "app"'));
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([], { tables }));
    const head = commitAll(sandbox.path, 'remove app');
    const command = ['check', '--only', check, '--json', '--verbose'];
    const local = await runGspot(sandbox.path, command);
    expect(local.code, local.stdout + local.stderr).toBe(0);
    expect(runReportSchema.parse(JSON.parse(local.stdout)).checks).toMatchObject([
        {
            check,
            status: 'skipped',
            cause: 'condition',
            note: 'gspot.toml matches HEAD. To check the last commit, run gspot check --only gspot/weakenings --base HEAD^ --verbose.',
        },
    ]);
    const compared = await runGspot(sandbox.path, [...command, '--base', 'HEAD^']);
    expect(compared.code, compared.stdout + compared.stderr).toBe(1);
    const expected = [
        { check, status: 'failed', findings: [{ rule: 'import-rule', fingerprint: 'import-rule:app:removed' }] },
    ];
    expect(runReportSchema.parse(JSON.parse(compared.stdout)).checks).toMatchObject(expected);
    const stdin = `refs/heads/main ${head} refs/heads/main ${base}\n`;
    const result = await runGspot(
        sandbox.path,
        [...command, '--hook', 'pre-push', '--', 'origin', 'unused'],
        {},
        { stdin },
    );
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const pushed = pushOutputSchema.parse(JSON.parse(result.stdout));
    expect(pushed.revisions).toMatchObject([{ report: { checks: expected } }]);
});
