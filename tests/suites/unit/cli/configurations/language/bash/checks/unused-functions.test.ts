import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { createSandbox } from '#tests/setup/sandboxes/create.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { BASH_SANDBOX } from '#tests/config/configurations/shared.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { assertCheckSample, listReportedChecks } from '#tests/setup/cli/samples.ts';

import {
    KSH_CALLER_FILES,
    UNUSED_FUNCTION_SAMPLE,
    LITERAL_FUNCTION_REFERENCES,
} from '#tests/config/configurations/language/bash.ts';

test('bash/unused-functions reports never-called in scripts/orphan.sh and passes after the fix', async () => {
    await using sandbox = await createSandbox(BASH_SANDBOX);
    await assertCheckSample(sandbox, UNUSED_FUNCTION_SAMPLE, listReportedChecks, BASH_SANDBOX.cleanSource);
});

test('Bats lifecycle hooks are called by the runner, and the same names in a script are not', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'test.bats':
            '#!/usr/bin/env bats\nsetup() { echo ready; }\nteardown() { echo done; }\nsetup_file() { echo ready; }\nteardown_file() { echo done; }\n',
        'helpers.sh': '#!/usr/bin/env bash\nsetup() { echo ready; }\n',
    });
    const findings = await runSandboxCheck(sandbox.path, 'bash/unused-functions');
    expect(findings.map(({ file, line, rule }) => ({ file, line, rule }))).toStrictEqual([
        { file: 'helpers.sh', line: 2, rule: 'never-called' },
    ]);
});

test('a zsh hook such as precmd gets no finding at level all, and the calls in its zsh file still count', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { level: 'all' }),
        'prompt.zsh': 'precmd() { print -n; _show_branch; }\n',
        'lib/git.sh': '#!/usr/bin/env bash\n_show_branch() { git branch --show-current; }\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'bash/unused-functions')).toStrictEqual([]);
});

test('a call from any script in the scope counts, without a source line', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'helpers/aliases.sh': '#!/usr/bin/env bash\n_create_aliases() { printf ready; }\n_unused() { printf idle; }\n',
        'setup.d/postfix.sh': '#!/usr/bin/env bash\n_create_aliases\n',
        'test/helper/common.bash': '#!/usr/bin/env bash\n_start_server() { printf ready; }\n',
        'test/server.bats': '#!/usr/bin/env bats\nload helper/common\n\n@test "starts" {\n  _start_server\n}\n',
    });
    const found = await runSandboxCheck(sandbox.path, 'bash/unused-functions');
    expect(found.map(({ file, message }) => ({ file, message }))).toStrictEqual([
        { file: 'helpers/aliases.sh', message: expect.stringContaining('_unused') as string },
    ]);
    await writeFile(join(sandbox.path, 'setup.d/postfix.sh'), '#!/usr/bin/env bash\n_create_aliases\n_unused\n');
    expect(await runSandboxCheck(sandbox.path, 'bash/unused-functions')).toStrictEqual([]);
});

test('a call from a ksh file without a shebang counts', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['bash']), ...KSH_CALLER_FILES });
    expect(await runSandboxCheck(sandbox.path, 'bash/unused-functions')).toStrictEqual([]);
});

test.each(LITERAL_FUNCTION_REFERENCES)('literal function argument %s counts as a reference', async (command) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'run.sh': `#!/usr/bin/env bash\n_each() { printf ready; }\n${command}\n`,
    });
    expect(await runSandboxCheck(sandbox.path, 'bash/unused-functions')).toStrictEqual([]);
});
