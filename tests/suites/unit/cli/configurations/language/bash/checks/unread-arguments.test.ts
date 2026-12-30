import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { createSandbox } from '#tests/setup/sandboxes/create.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { BASH_SANDBOX } from '#tests/config/configurations/shared.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { assertCheckSample, listReportedChecks } from '#tests/setup/cli/samples.ts';
import { UNREAD_ARGUMENT_CASES, KSH_UNREAD_ARGUMENT_SAMPLE } from '#tests/config/configurations/language/bash.ts';

test.each([...UNREAD_ARGUMENT_CASES])(
    'bash/unread-arguments reports $expected.rule in $expected.file and passes after the fix',
    async (row) => {
        const sample = { check: 'bash/unread-arguments', ...row };
        await using sandbox = await createSandbox(BASH_SANDBOX);
        await assertCheckSample(sandbox, sample, listReportedChecks, BASH_SANDBOX.cleanSource);
    },
);

test('argument counts stay in their script and reach functions in sourced libraries', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'first.sh': `#!/usr/bin/env bash
_show() { echo "$1"; }
_show one two
`,
        'second.sh': '#!/usr/bin/env bash\n_show() { echo "$1"; }\n',
    });
    const found = await runSandboxCheck(sandbox.path, 'bash/unread-arguments');
    expect(found.map(({ file }) => file)).toStrictEqual(['first.sh']);
    await writeFile(
        join(sandbox.path, 'first.sh'),
        `#!/usr/bin/env bash
. ./second.sh
_show one two
`,
    );
    const corrected = await runSandboxCheck(sandbox.path, 'bash/unread-arguments');
    expect(corrected.map(({ file }) => file)).toStrictEqual(['second.sh']);
});

test('a ksh file without a shebang reports a call with an argument that its function never reads', async () => {
    const { files, expected } = KSH_UNREAD_ARGUMENT_SAMPLE;
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['bash']), ...files });
    const found = await runSandboxCheck(sandbox.path, 'bash/unread-arguments');
    expect(found.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([...expected]);
});

test('a zsh function that prints $argv[1] and is called with one argument gets no finding', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'prompt.zsh': '_greet() { print -r -- "$argv[1]"; }\n_greet world\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'bash/unread-arguments')).toStrictEqual([]);
});

test('a function that reads flags with getopts accepts its positional arguments', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { level: 'all' }),
        'source.sh': 'main() { while getopts "v" option; do printf "%s\\n" "$option"; done; }\nmain -v\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'bash/unread-arguments')).toStrictEqual([]);
});

test('a call that forwards "$@" adds no argument', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'source.sh': String.raw`#!/usr/bin/env bash
_show() { printf 'x\n'; }
_wrap() { _show "$@"; }
_wrap
`,
    });
    expect(await runSandboxCheck(sandbox.path, 'bash/unread-arguments')).toStrictEqual([]);
});
