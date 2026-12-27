import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { getTool } from '#cli/manifests/tools.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { parseBashScript } from '#cli/parsers/code/bash/script.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { CLEAN_BASH_SCRIPT } from '#tests/config/setup/languages.ts';
import { SUBFOLDER_UNDO_CASES } from '#tests/config/commands/lookup.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('explain <check> lists the minimum versions of the tools that the check runs, not of every tool of its configuration', async () => {
    await using sandbox = await createGitSandbox({});
    const minimum = getTool(readConfigurations().values(), 'node').min_version;
    const result = await runGspot(sandbox.path, ['explain', 'javascript/eslint']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.stdout.split('\n').filter((line) => line.startsWith('Needs '))).toStrictEqual([
        `Needs node ${String(minimum)} or newer.`,
    ]);
});

test('explain of a check says whether its configuration is selected and names the add command', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'source.sh': 'echo example\n',
    });
    const selected = await runGspot(sandbox.path, ['explain', 'bash/shellcheck']);
    expect({ code: selected.code, stderr: selected.stderr }).toStrictEqual({ code: 0, stderr: '' });
    expect(selected.stdout.split('\n').filter((line) => line.startsWith('Selected in this repository:'))).toStrictEqual(
        ['Selected in this repository: yes'],
    );
    const unselected = await runGspot(sandbox.path, ['explain', 'docker/hadolint']);
    expect({ code: unselected.code, stderr: unselected.stderr }).toStrictEqual({ code: 0, stderr: '' });
    expect(
        unselected.stdout.split('\n').filter((line) => line.startsWith('Selected in this repository:')),
    ).toStrictEqual(['Selected in this repository: no (gspot add docker)']);
});

test.each(['structure/function-order', 'agents/nested-files'])(
    'explain of a check lists the rule files that its record names: %s',
    async (check) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['bash'], { rules: true }),
            'source.sh': 'echo example\n',
        });
        const result = await runGspot(sandbox.path, ['explain', check, '--json']);
        expect(result.code, result.stderr).toBe(0);
        expect(JSON.parse(result.stdout)).toMatchObject({ ruleFiles: ['WORKING.md'] });
    },
);

test.each([
    { subject: ['bash/shellcheck'], fields: { kind: 'check', selected: true } },
    { subject: ['yaml/syntax', 'documents'], fields: { kind: 'lint-rule' } },
])('explain --json carries each command that its text prints: $subject', async ({ subject, fields }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['bash', 'yaml']) });
    const text = await runGspot(sandbox.path, ['explain', ...subject]);
    const json = await runGspot(sandbox.path, ['explain', ...subject, '--json']);
    expect(json.code, json.stderr).toBe(0);
    const commands = text.stdout
        .split('\n')
        .flatMap((line) => /: (?<command>gspot .+)$/u.exec(line)?.groups?.['command'] ?? []);
    expect(commands.length).toBeGreaterThan(1);
    for (const command of commands) expect(json.stdout).toContain(JSON.stringify(command).slice(1, -1));
    expect(JSON.parse(json.stdout)).toMatchObject(fields);
});

test.each(SUBFOLDER_UNDO_CASES)(
    'the undo command $undo, printed in a subfolder, removes the ignore from there',
    async ({ tables, undo }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['bash'], { tables }),
            'scripts/entry.sh': CLEAN_BASH_SCRIPT,
        });
        const folder = join(sandbox.path, 'scripts');
        const explained = await runGspot(folder, ['explain', 'bash/shellcheck', '--json']);
        const { ignores } = JSON.parse(explained.stdout) as { ignores: Array<{ command: string }> };
        const command = ignores[0]?.command ?? '';
        expect(command).toBe(undo);
        const parsed = await parseBashScript(command);
        const removed = await runGspot(folder, parsed.commands[0]!.arguments as string[]);
        expect(removed.code, removed.stdout + removed.stderr).toBe(0);
        expect(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')).not.toContain('[[ignore]]');
    },
);

test.each([
    { commandArguments: ['explain', 'gspot/weakenings'] },
    { commandArguments: ['explain', 'gspot/weakenings', 'level'] },
])(
    '$commandArguments prints no path ignore, which cannot clear a finding on gspot.toml',
    async ({ commandArguments }) => {
        await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
        const result = await runGspot(sandbox.path, commandArguments);
        expect(result.code, result.stdout + result.stderr).toBe(0);
        expect(result.stdout).not.toContain('--paths');
        expect(result.stdout).toContain('gspot ignore gspot/weakenings --rule');
    },
);
