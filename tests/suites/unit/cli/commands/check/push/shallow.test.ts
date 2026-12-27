import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';
import { testdir, createFileTree } from 'testdirs';
import { openSession } from '#cli/engine/session.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import type { CommandFailureJson } from '#cli/types/system.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { runGitStep, readHeadCommit } from '#tests/setup/system/git.ts';
import { SHALLOW_CLONE_HELP } from '#cli/config/repository/revisions.ts';
import { BASH_SYNTAX_CHECK, buildSandboxSettings } from '#tests/setup/cli/settings.ts';

test('a pre-push check in a shallow clone refuses commits/commitlint-pushed and names git fetch --unshallow', async () => {
    await using sandbox = await testdir();
    const source = join(sandbox.path, 'source');
    await createFileTree(source, {
        'gspot.toml': buildSandboxSettings(['bash', 'commits'], { tables: BASH_SYNTAX_CHECK, level: 'all' }),
        'source.sh': 'echo base\n',
    });
    runGitStep(source, ['init', '-q']);
    using session = await openSession(source);
    await writeEveryGeneratedFile(session, openFileSystem(source));
    runGitStep(source, ['add', '-A']);
    runGitStep(source, ['commit', '-qm', 'chore: initialize']);
    await writeFile(join(source, 'source.sh'), 'echo selected\n');
    runGitStep(source, ['commit', '-qam', 'feat: select source']);
    const selected = readHeadCommit(source)!;
    runGitStep(sandbox.path, ['clone', '--depth=1', pathToFileURL(source).href, 'checkout']);
    const checkout = join(sandbox.path, 'checkout');
    const commandArguments = ['check', '--hook', 'pre-push', '--json', '--only', 'commits/commitlint-pushed'];
    const remote = ['--', 'unseen', 'unused'];
    const input = { stdin: `refs/heads/main ${selected} refs/heads/main ${'0'.repeat(selected.length)}\n` };
    runGitStep(checkout, ['remote', 'add', 'unseen', pathToFileURL(source).href]);
    const refused = await runGspot(checkout, [...commandArguments, ...remote], {}, input);
    expect(refused.code, refused.stdout + refused.stderr).toBe(2);
    const { message } = JSON.parse(refused.stdout) as CommandFailureJson;
    expect(message).toContain('commits/commitlint-pushed');
    expect(message).toContain(SHALLOW_CLONE_HELP);
});
