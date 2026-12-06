import { test, expect } from 'bun:test';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { BATS_FLAG, SHELLCHECK_DIALECT_FLAG } from '#cli/config/configurations/bash/scripts.ts';

async function runShellcheck(files: Record<string, string>): Promise<string[][]> {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        '.gspot/configurations/bash/shellcheckrc': '',
        ...files,
    });
    using _pins = fakeToolExecutables(['shellcheck']);
    using run = fakeCommands('shellcheck').mockResolvedValue({
        code: 0,
        stdout: '',
        stderr: '',
        end: 'exited',
        duration: 1,
    });
    await runSandboxCheck(sandbox.path, 'bash/shellcheck');
    return run.mock.calls.map(([command]) => [...command]);
}

test('bash/shellcheck leaves out the bats warnings for a bats script without an extension', async () => {
    const commands = await runShellcheck({ 'test/server': '#!/usr/bin/env bats\n' });
    expect(commands.map((command) => [command[1], command.at(-1)])).toStrictEqual([[BATS_FLAG, 'test/server']]);
});

test('bash/shellcheck passes no dialect for an ash script without an extension', async () => {
    const commands = await runShellcheck({ deploy: '#!/bin/ash\n' });
    expect(
        commands.map((command) => [
            command.find((argument) => argument.startsWith(SHELLCHECK_DIALECT_FLAG)),
            command.at(-1),
        ]),
    ).toStrictEqual([[undefined, 'deploy']]);
});

test('bash/shellcheck passes the Bash dialect for a .sh script whose shebang names a shell that gspot does not tag', async () => {
    const commands = await runShellcheck({ 'deploy.sh': '#!/bin/yash\n' });
    expect(
        commands.map((command) => [
            command.find((argument) => argument.startsWith(SHELLCHECK_DIALECT_FLAG)),
            command.at(-1),
        ]),
    ).toStrictEqual([[`${SHELLCHECK_DIALECT_FLAG}bash`, 'deploy.sh']]);
});
