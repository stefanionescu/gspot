import * as os from 'node:os';
import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, spyOn, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { FAKE_TOOL } from '#tests/setup/system/programs.ts';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import type { CommandFailureJson } from '#cli/types/system.ts';
import { fakeTerminals } from '#tests/setup/system/terminal.ts';
import { PUSH_STDIN_MESSAGE } from '#cli/config/commands/check.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { CLEAN_BASH_SCRIPT } from '#tests/config/setup/languages.ts';
import { PUSH_INPUT_REFUSALS } from '#tests/config/commands/check.ts';
import { spawnBlockingCommand } from '#tests/setup/system/processes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { commitAll, runGitStep, writeIndexEntries } from '#tests/setup/system/git.ts';

async function createFixableSandbox(): Promise<Awaited<ReturnType<typeof testdir>>> {
    const fix = [...FAKE_TOOL, '--text', 'fixed\n', 'source.txt'];
    const check = {
        id: 'sandbox/fixable',
        command: FAKE_TOOL,
        fix,
        paths: ['source.txt'],
        stage: 'commit',
    };
    const sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: stringify({ command_check: [check] }) }),
        'source.txt': 'original\n',
    });

    commitAll(sandbox.path);
    return sandbox;
}

test.each(['commit-msg', 'pre-push'])(
    'the %s hook refuses a commit check before reading the hook input',
    async (hook) => {
        await using sandbox = await createFixableSandbox();
        const commandArguments = ['check', '--only', 'sandbox/fixable', '--hook', hook, '--json'];
        if (hook === 'commit-msg') commandArguments.push('--', 'unread-message');
        const result = await runGspot(sandbox.path, commandArguments);
        expect(result.code, result.stdout + result.stderr).toBe(2);
        const failure = JSON.parse(result.stdout) as CommandFailureJson;
        expect(failure).toMatchObject({ error: 'arguments' });
        expect(failure.message).toContain('sandbox/fixable');
        expect(failure.message).toContain(hook);
        expect(failure.message).toContain('commit');
    },
);

test('check refuses the commitlint check outside the commit-msg hook and names the hook command', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['commits']) }, { commit: true });
    const refused = await runGspot(sandbox.path, ['check', '--only', 'commits/commitlint']);
    expect(refused.code, refused.stdout + refused.stderr).toBe(2);
    expect(refused.stderr).toContain('gspot check --hook commit-msg');
});

test('--only names the configuration that an unselected check needs', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const result = await runGspot(sandbox.path, ['check', '--only', 'python/ruff', '--json']);
    expect(result.code).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchObject({
        error: 'arguments',
        message: expect.stringContaining('gspot add python') as string,
    });
});

test.each([
    { flags: ['--staged', '--fix'], named: ['--fix', '--staged'] },
    { flags: ['--staged', '--base', 'HEAD'], named: ['--base', '--staged'] },
    {
        flags: ['--hook', 'pre-push', '--staged', '--base', 'HEAD', '--fix'],
        named: ['--staged', '--base', '--fix', '--hook pre-push'],
    },
    {
        flags: ['--hook', 'commit-msg', '--staged', '--base', 'HEAD', '--fix'],
        named: ['--staged', '--base', '--fix', '--hook commit-msg'],
    },
])('check $flags exits 2, names the conflict, and leaves the working tree as it was', async ({ flags, named }) => {
    await using sandbox = await createFixableSandbox();
    const refused = await runGspot(sandbox.path, ['check', ...flags, '--json']);
    expect(refused.code, refused.stdout + refused.stderr).toBe(2);
    const failure = JSON.parse(refused.stdout) as CommandFailureJson;
    expect(failure.error).toBe('arguments');
    for (const name of named) expect(failure.message).toContain(name);
    expect(runGitStep(sandbox.path, ['status', '--porcelain'])).toBe('');
});

test.each([...PUSH_INPUT_REFUSALS])(
    'a pre-push check given $name exits 2 and names the input error',
    async ({ stdin, message }) => {
        await using sandbox = await createFixableSandbox();
        const refused = await runGspot(
            sandbox.path,
            ['check', '--hook', 'pre-push', '--json', '--', 'origin', 'unused'],
            {},
            { stdin: typeof stdin === 'string' ? stdin : Buffer.from(stdin) },
        );
        expect(refused.code).toBe(2);
        expect(JSON.parse(refused.stdout)).toMatchObject({ error: 'git', message });
    },
);

test('check --hook pre-push refuses a terminal on stdin', async () => {
    await using sandbox = await createFixableSandbox();
    using _terminal = fakeTerminals([[process.stdin, true]]);
    const refused = await runGspot(sandbox.path, ['check', '--hook', 'pre-push', '--json', '--', 'origin', 'unused']);
    expect(refused.code, refused.stdout + refused.stderr).toBe(2);
    expect(JSON.parse(refused.stdout)).toMatchObject({ error: 'arguments', message: PUSH_STDIN_MESSAGE });
});

test('a staged check after a write of the generated files names the setup files that are not staged', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'source.sh': CLEAN_BASH_SCRIPT,
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    runGitStep(sandbox.path, ['add', '--', 'source.sh', 'gspot.toml']);
    const refused = await runGspot(sandbox.path, ['check', '--staged', '--json']);
    expect(refused.code, refused.stdout + refused.stderr).toBe(2);
    expect(JSON.parse(refused.stdout)).toMatchObject({
        error: 'git',
        message: expect.stringContaining('.gspot/') as string,
    });
});

test('a staged check during a merge conflict exits 2, names the conflict, and leaves no copy behind', async () => {
    await using sandbox = await createFixableSandbox();
    runGitStep(sandbox.path, ['checkout', '-qb', 'other']);
    await writeFile(join(sandbox.path, 'source.txt'), 'other\n');
    runGitStep(sandbox.path, ['commit', '-qam', 'Other']);
    runGitStep(sandbox.path, ['checkout', '-q', '-']);
    await writeFile(join(sandbox.path, 'source.txt'), 'main\n');
    runGitStep(sandbox.path, ['commit', '-qam', 'Main']);
    expect(spawnBlockingCommand(['git', 'merge', '-q', 'other'], { cwd: sandbox.path, env: {} }).code).toBe(1);
    await using temporary = await testdir();
    using _temporaryFolder = spyOn(os, 'tmpdir').mockReturnValue(temporary.path);
    const refused = await runGspot(sandbox.path, ['check', '--staged', '--json']);
    expect(refused.code, refused.stdout + refused.stderr).toBe(2);
    expect(JSON.parse(refused.stdout)).toMatchObject({
        error: 'git',
        message: expect.stringContaining('source.txt') as string,
    });
    expect(await readdir(temporary.path)).toStrictEqual([]);
});

test('a staged check reports a file name that is not UTF-8 and leaves no copy behind', async () => {
    await using sandbox = await createFixableSandbox();
    writeIndexEntries(sandbox.path, 'source.txt', String.raw`"bad-\377.txt"`, [0]);
    await using temporary = await testdir();
    using _temporaryFolder = spyOn(os, 'tmpdir').mockReturnValue(temporary.path);
    const refused = await runGspot(sandbox.path, ['check', '--staged', '--only', 'repository/encoding', '--json']);
    expect(refused.code, refused.stdout + refused.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(refused.stdout));
    const encoding = report.checks.find(({ check }) => check === 'repository/encoding');
    expect(encoding?.findings).toStrictEqual([
        {
            check: 'repository/encoding',
            file: String.raw`"bad-\377.txt"`,
            line: 1,
            rule: 'path-encoding',
            explain: 'gspot explain repository/encoding path-encoding',
            message: expect.any(String) as string,
            fixable: false,
        },
    ]);
    expect(await readdir(temporary.path)).toStrictEqual([]);
});

test.each([
    ['an empty --only list', ['check', '--only', ','], '--only'],
    ['an unknown --skip check', ['check', '--skip', 'bash/unknown'], 'bash/unknown'],
] as const)('check with %s exits 2 and names the refused argument', async (_, commandArguments, refusedArgument) => {
    await using sandbox = await createFixableSandbox();
    const refused = await runGspot(sandbox.path, [...commandArguments, '--json']);
    expect(refused.code, refused.stdout + refused.stderr).toBe(2);
    expect(JSON.parse(refused.stdout)).toMatchObject({
        error: 'arguments',
        message: expect.stringContaining(refusedArgument) as string,
    });
});

test('--only names the missing scope and runs after that folder is restored', async () => {
    const scopes = [{ path: 'db', configurations: ['sql'] }];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { scopes, level: 'all', tables: '[sql]\ndialect = "postgres"\n' }),
    });
    const command = ['check', '--only', 'sql/keywords', '--json'];
    const missing = await runGspot(sandbox.path, command);
    expect(missing.code).toBe(2);
    expect(JSON.parse(missing.stdout)).toMatchObject({
        error: 'arguments',
        message: 'db selects sql for sql/keywords. Restore the missing folder db or change its scope in gspot.toml.',
    });
    const help = await runGspot(sandbox.path, ['explain', 'sql/keywords']);
    expect(help.code, help.stdout + help.stderr).toBe(0);
    expect(help.stdout).toContain('sql/keywords');
    await mkdir(join(sandbox.path, 'db'));
    await writeFile(join(sandbox.path, 'db/example.sql'), 'SELECT 1;\n');
    const restored = await runGspot(sandbox.path, command);
    expect(restored.code, restored.stdout + restored.stderr).toBe(0);
    expect(runReportSchema.parse(JSON.parse(restored.stdout)).checks).toMatchObject([
        { check: 'sql/keywords', scope: 'db', status: 'passed' },
    ]);
});
