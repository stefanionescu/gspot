import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { appendFile } from 'node:fs/promises';
import { RELEASE_COMMAND } from '#tests/setup/cli/scripts.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { spawnBlockingCommand } from '#tests/setup/system/processes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test.each([
    { command: ['changelog', 'not-a-version'], message: 'MAJOR.MINOR.PATCH' },
    { command: ['check-ci', 'HEAD'], message: 'Invalid Git commit.' },
    { command: ['unknown'], message: 'Use mise run release' },
])('release commands validate $command before looking up any refs', async ({ command, message }) => {
    await using sandbox = await testdir();
    const result = spawnBlockingCommand([...RELEASE_COMMAND, ...command], {
        cwd: sandbox.path,
        env: { PATH: sandbox.path },
    });
    expect(result.code).not.toBe(0);
    expect(result.stderr).toContain(message);
    expect(result.stdout).toBe('');
});

test('the first changelog includes every feature and independent breaking changes', async () => {
    await using sandbox = await createGitSandbox({ 'api.ts': 'hello' });
    commitAll(sandbox.path, 'feat(cli): add a report');
    await appendFile(join(sandbox.path, 'api.ts'), '!');
    commitAll(
        sandbox.path,
        `refactor!: remove the old output

BREAKING CHANGE: Select JSON.
Read the new fields.`,
    );
    const result = spawnBlockingCommand([...RELEASE_COMMAND, 'changelog', '1.0.0'], { cwd: sandbox.path });
    expect(result.code, result.stderr).toBe(0);
    expect(result.stdout).toContain('feat(cli): add a report');
    expect(result.stdout).toContain('refactor!: remove the old output');
    expect(result.stdout).toContain('BREAKING CHANGE: Select JSON. Read the new fields.');
    expect(result.stdout).not.toContain('/compare/');
});

test.each([
    { tagged: true, name: 'a tagged target' },
    { tagged: false, name: 'an untagged target' },
])('the changelog stops at the previous tag for $name', async ({ tagged }) => {
    await using sandbox = await createGitSandbox({ 'api.ts': 'first' });
    const unrelated = commitAll(sandbox.path, 'fix: unrelated');
    runGitStep(sandbox.path, ['update-ref', 'refs/tags/v1.0.0', unrelated]);
    await appendFile(join(sandbox.path, 'api.ts'), 'second');
    const release = commitAll(sandbox.path, 'fix!: current');
    if (tagged) runGitStep(sandbox.path, ['update-ref', 'refs/tags/v1.1.0', release]);
    await appendFile(join(sandbox.path, 'api.ts'), 'third');
    commitAll(sandbox.path, 'perf: after');
    const result = spawnBlockingCommand([...RELEASE_COMMAND, 'changelog', '1.1.0'], { cwd: sandbox.path });
    expect(result.code, result.stderr).toBe(0);
    expect(result.stdout).toContain('/compare/v1.0.0...v1.1.0');
    expect(result.stdout).not.toContain('fix: unrelated');
    expect(result.stdout.match(/fix!: current/gu)).toHaveLength(2);
    expect(result.stdout.includes('perf: after')).toBe(!tagged);
});

test.each([
    { code: 128, output: '', error: 'cannot read refs' },
    { code: 0, output: 'bad record', error: 'malformed' },
])('git status $code with invalid history never prints release material', async ({ code, output, error }) => {
    await using sandbox = await testdir();
    const PATH = await writeProgramCommand(
        sandbox.path,
        'git',
        'fakes/tool',
        '--stdout',
        output,
        '--stderr',
        'cannot read refs',
        '--exit',
        String(code),
        '--',
    );
    const result = spawnBlockingCommand([...RELEASE_COMMAND, 'changelog', '1.1.0'], {
        cwd: sandbox.path,
        env: { PATH },
    });
    expect(result.code).not.toBe(0);
    expect(result.stderr.toLowerCase()).toContain(error);
    expect(result.stdout).toBe('');
});
