import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { pathOutputSchema } from '#tests/schemas/setup.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { CLEAN_BASH_SCRIPT } from '#tests/config/setup/languages.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { LEVEL_OFF_REMEDY, IGNORED_FILE_REMEDY, SYNTAX_CHECK_TABLES } from '#tests/config/commands/lookup.ts';

test('a path explanation names its scope and kind, and shows the checks that the level turns off', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'run.sh': 'echo example\n',
    });
    const result = await runGspot(sandbox.path, ['explain', './run.sh']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain('run.sh  (scope ., kind source');
    expect(result.stdout).toMatch(/^ {2}bash\/shellcheck {2}\w+ {2}on$/mu);
    expect(result.stdout).toMatch(/^ {2}\S+ {2}\w+ {2}skipped \(level\)$/mu);
});

test('a path explanation lists the command checks and the ignores that apply', async () => {
    await using sandbox = await createGitSandbox({});
    const settings = buildSandboxSettings([], {
        rules: true,
        scopes: [{ path: 'api', configurations: [] }],
        tables: SYNTAX_CHECK_TABLES,
    });
    await createFileTree(sandbox.path, {
        'gspot.toml': buildSandboxSettings([], {
            rules: true,
            scopes: [{ path: 'api', configurations: [] }],
            tables: SYNTAX_CHECK_TABLES,
            ignore: { checks: ['project/syntax'], reason: 'The sandbox tests a disabled check.' },
        }),
        'api/build.sh': CLEAN_BASH_SCRIPT,
    });
    const ignored = await runGspot(sandbox.path, ['explain', './api/build.sh', '--json']);
    expect(ignored.code).toBe(0);
    expect(JSON.parse(ignored.stdout)).toMatchObject({
        ignores: [{ check: 'project/syntax', reason: 'The sandbox tests a disabled check.' }],
    });
    await writeFile(join(sandbox.path, 'gspot.toml'), settings);
    const corrected = await runGspot(sandbox.path, ['explain', './api/build.sh', '--json']);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
    const explanation = pathOutputSchema.parse(JSON.parse(corrected.stdout));
    expect(explanation.ignores).toStrictEqual([]);
    expect(explanation.checks.find(({ check }) => check === 'project/syntax')).toStrictEqual({
        check: 'project/syntax',
        runs: 'files',
        stage: 'manual',
        status: 'on',
    });
    expect(explanation.unchecked).toBeNull();
    expect(pathOutputSchema.parse(JSON.parse(ignored.stdout)).checks.map(({ check }) => check)).toStrictEqual(
        explanation.checks.map(({ check }) => check),
    );
});

test('the remedy for a file that ignores keep from every check names the undo of each ignore that keeps a check from reading it, and none for Ruff', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], { tables: IGNORED_FILE_REMEDY.tables }),
        'drafts/notes.txt': 'notes\n',
    });
    const result = await runGspot(sandbox.path, ['explain', './drafts/notes.txt', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(pathOutputSchema.parse(JSON.parse(result.stdout)).remedy).toBe(IGNORED_FILE_REMEDY.remedy);
});

test('the remedy leaves out the undo of an ignore whose check the level turns off', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { tables: LEVEL_OFF_REMEDY.tables }),
        'drafts/run.sh': 'echo draft\n',
    });
    const result = await runGspot(sandbox.path, ['explain', './drafts/run.sh', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(pathOutputSchema.parse(JSON.parse(result.stdout)).remedy).toBe(LEVEL_OFF_REMEDY.remedy);
});

test('explaining a file lists checks of that file and leaves commits and messages to their own subjects', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['commits', 'secrets', 'spelling']),
        'notes/task.txt': 'Remember the tickets.\n',
    });
    const result = await runGspot(join(sandbox.path, 'notes'), ['explain', 'task.txt', '--json']);
    expect(result.code).toBe(0);
    const { checks } = pathOutputSchema.parse(JSON.parse(result.stdout));
    expect(checks.filter(({ check }) => check === 'spelling/typos')).toMatchObject([{ status: 'on' }]);
    expect(
        checks.filter(({ stage, check }) => stage === 'message' || check === 'secrets/gitleaks-pushed'),
    ).toStrictEqual([]);
});

test.each(['run.sh', './run.sh'])('explain resolves %s from its calling folder', async (subject) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'run.sh': 'printf "root\\n"\n',
        'src/run.sh': 'printf "source\\n"\n',
    });
    const cwd = join(sandbox.path, 'src');
    const before = await runGspot(cwd, ['explain', subject, '--json']);
    expect(before.code, before.stdout + before.stderr).toBe(0);
    expect(JSON.parse(before.stdout)).toMatchObject({ kind: 'path', subject: 'src/run.sh', path: 'src/run.sh' });
});

test('explain of a file without gspot.toml names gspot init', async () => {
    await using sandbox = await createGitSandbox({ 'a.txt': 'a\n' });
    const result = await runGspot(sandbox.path, ['explain', './a.txt', '--json']);
    expect(result.code).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchObject({
        error: 'arguments',
        message: expect.stringContaining('gspot init') as string,
    });
});
