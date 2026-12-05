import { test, expect } from 'bun:test';
import { getTool } from '#cli/manifests/tools.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { fakeCommands } from '#tests/setup/system/fakes.ts';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { fakeToolExecutables } from '#tests/setup/cli/tools.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { buildProcessResult } from '#tests/setup/system/processes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { BATS_FLAG, SHELLCHECK_DIALECT_FLAG } from '#cli/config/configurations/bash/scripts.ts';

async function runShellcheck(files: Record<string, string>): Promise<string[][]> {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        '.gspot/configurations/bash/shellcheckrc': '',
        ...files,
    });
    using _pins = fakeToolExecutables([getTool(readConfigurations().values(), 'shellcheck')]);
    using run = fakeCommands('shellcheck').mockResolvedValue(buildProcessResult());
    await runSandboxCheck(sandbox.path, 'bash/shellcheck');
    return run.mock.calls.map(([command]) => [...command]);
}

test('bash/shellcheck leaves out the bats warnings for a bats script without an extension', async () => {
    const commands = await runShellcheck({ 'test/server': '#!/usr/bin/env bats\n' });
    expect(commands.map((command) => [command[1], command.at(-1)])).toStrictEqual([[BATS_FLAG, 'test/server']]);
});

test('bash/shellcheck passes no dialect for a .sh script whose shebang names a shell that gspot does not tag', async () => {
    const commands = await runShellcheck({ 'deploy.sh': '#!/bin/ash\n' });
    expect(
        commands.map((command) => [
            command.find((argument) => argument.startsWith(SHELLCHECK_DIALECT_FLAG)),
            command.at(-1),
        ]),
    ).toStrictEqual([[undefined, 'deploy.sh']]);
});
