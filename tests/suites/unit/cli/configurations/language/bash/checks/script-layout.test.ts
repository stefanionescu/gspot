import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { runSandboxCheck } from '#tests/setup/cli/checks.ts';
import { createSandbox } from '#tests/setup/sandboxes/create.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { BASH_SANDBOX } from '#tests/config/configurations/shared.ts';
import { commitAll, markExecutable } from '#tests/setup/system/git.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { assertCheckSample, listReportedChecks } from '#tests/setup/cli/samples.ts';

import {
    LAYOUT_RULE_CASES,
    SCRIPT_LAYOUT_SAMPLE,
    ENVIRONMENT_READER_SCOPE_TABLES,
} from '#tests/config/configurations/language/bash.ts';

test('an environment reader that only its scope declares may run top-level commands', async () => {
    await using sandbox = await createGitSandbox({
        'tools/env.sh': '#!/usr/bin/env bash\nload_environment\n',
        'gspot.toml': buildSandboxSettings(['bash'], { level: 'all', tables: ENVIRONMENT_READER_SCOPE_TABLES }),
    });
    expect(await runSandboxCheck(sandbox.path, 'bash/script-layout', { scope: 'tools' })).toStrictEqual([]);
});

test('bash/script-layout reports strict-mode in scripts/headless.sh and passes after the fix', async () => {
    await using sandbox = await createSandbox(BASH_SANDBOX);
    await assertCheckSample(sandbox, SCRIPT_LAYOUT_SAMPLE, listReportedChecks, BASH_SANDBOX.cleanSource);
});

test('library declarations span array and heredoc lines without creating flow findings', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'library.sh': '#!/usr/bin/env bash\nvalues=(\n  first\n  second\n)\ntext=$(cat <<EOF\nmessage\nEOF\n)\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'bash/script-layout')).toStrictEqual([]);
    await writeFile(
        join(sandbox.path, 'library.sh'),
        '#!/usr/bin/env bash\nexport LOG_DIR=/tmp/logs\ndeclare -g -x MODE=fast\necho ready\n',
    );
    const found = await runSandboxCheck(sandbox.path, 'bash/script-layout');
    expect(found.map(({ rule, line }) => ({ rule, line }))).toStrictEqual([{ rule: 'library-flow', line: 4 }]);
});

test('a Bash shebang passes in a script with CRLF line ends', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { level: 'all' }),
        'library.sh': '#!/usr/bin/env bash\r\nVALUE=1\r\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'bash/script-layout')).toStrictEqual([]);
});

test('Bash layout skips Bats tests, Zsh files and Korn shell shebangs', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'sample.bats': '@test "ready" {\n  true\n}\n',
        'sample.zsh': 'print ready\n',
        'sample.sh': '#!/usr/bin/env ksh\nprint ready\n',
    });
    expect(await runSandboxCheck(sandbox.path, 'bash/script-layout')).toStrictEqual([]);
});

test.each(LAYOUT_RULE_CASES)('Bash layout reports $rule and passes its repair', async (sample) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { level: 'all' }),
        'script.sh': sample.source,
    });
    if (sample.executable) await markExecutable(sandbox.path, 'script.sh');
    const findings = await runSandboxCheck(sandbox.path, 'bash/script-layout');
    expect(findings.map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: 'script.sh', rule: sample.rule },
    ]);
    await writeFile(join(sandbox.path, 'script.sh'), sample.corrected);
    if (sample.rule === 'executable-bit') await markExecutable(sandbox.path, 'script.sh');
    expect(await runSandboxCheck(sandbox.path, 'bash/script-layout')).toStrictEqual([]);
});

test('a trap that leaves the temporary folder in place is reported as mktemp-trap, and the right trap passes', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { level: 'all' }),
        'source.sh': "#!/usr/bin/env bash\nset -euo pipefail\ntmp=$(mktemp -d)\ntrap 'rm -rf /etc' EXIT\n",
    });
    commitAll(sandbox.path);
    await markExecutable(sandbox.path, 'source.sh');
    const findings = await runSandboxCheck(sandbox.path, 'bash/script-layout');
    expect(findings.map(({ rule, line }) => ({ rule, line }))).toStrictEqual([{ rule: 'mktemp-trap', line: 3 }]);
    await writeFile(
        join(sandbox.path, 'source.sh'),
        '#!/usr/bin/env bash\nset -euo pipefail\ntmp=$(mktemp -d)\ntrap \'rm -rf -- "$tmp"\' EXIT\n',
    );
    expect(await runSandboxCheck(sandbox.path, 'bash/script-layout')).toStrictEqual([]);
});
