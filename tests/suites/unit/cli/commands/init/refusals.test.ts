import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, spyOn, expect } from 'bun:test';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { readTree } from '#tests/setup/system/files.ts';
import * as installers from '#cli/tools/installers/install.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { GSPOT_INIT, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { CLEAN_BASH_SCRIPT } from '#tests/config/setup/languages.ts';
import { readdir, symlink, readFile, writeFile } from 'node:fs/promises';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runGspot, assertRefusalWithoutWrites } from '#tests/setup/cli/commands.ts';
import { AUTHORED_TEXT, EMPTY_TOOL_INSTALL } from '#tests/config/setup/sandboxes.ts';

const UNCOMMITTED_FORMAT_CASES = ['unborn Git', 'untracked', 'staged changes', 'unstaged changes'].map((state) => ({
    path: '.prettierrc',
    original: '{"printWidth": 100}\n',
    changed: '{"printWidth": 90}\n',
    state,
}));

async function prepareUncommittedFormat(
    root: string,
    scenario: (typeof UNCOMMITTED_FORMAT_CASES)[number],
): Promise<void> {
    const { state, path, original, changed } = scenario;
    if (state === 'untracked') commitAll(root);
    await writeFile(join(root, path), original);
    if (!(state === 'staged changes' || state === 'unstaged changes')) {
        return;
    }

    commitAll(root);
    await writeFile(join(root, path), changed);
    if (state === 'staged changes') runGitStep(root, ['add', '--', path]);
}

test('init refuses an unreadable package.json before writing', async () => {
    using _install = spyOn(installers, 'installTools').mockResolvedValue(EMPTY_TOOL_INSTALL);
    await using sandbox = await createGitSandbox({ 'package.json': '{', 'source.ts': 'export {};\n' });

    await assertRefusalWithoutWrites(sandbox.path, ['init'], 'parse');
});

test('init in a repository that already has gspot.toml exits 2 and changes nothing', async () => {
    using _install = spyOn(installers, 'installTools').mockResolvedValue(EMPTY_TOOL_INSTALL);
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { rules: true }),
        'scripts/a.sh': CLEAN_BASH_SCRIPT,
    });

    commitAll(sandbox.path);
    await assertRefusalWithoutWrites(sandbox.path, ['init'], 'arguments');
});

test('a linked .gspot folder stops init, and nothing outside changes', async () => {
    using _install = spyOn(installers, 'installTools').mockResolvedValue(EMPTY_TOOL_INSTALL);
    await using sandbox = await testdir({ 'project/entry.sh': 'echo example\n', 'outside/sentinel': AUTHORED_TEXT });
    const project = join(sandbox.path, 'project');
    runGitStep(project, ['init', '--quiet']);
    const outside = join(sandbox.path, 'outside');
    await symlink(outside, join(project, GSPOT_FOLDER));
    const refused = await runGspot(project, ['init', '--configurations', 'bash', '--json']);
    expect(refused.code, refused.stdout + refused.stderr).toBe(2);
    expect(JSON.parse(refused.stdout)).toMatchObject({ error: 'filesystem' });
    expect(await readFile(join(outside, 'sentinel'), 'utf8')).toBe(AUTHORED_TEXT);
    expect(await readdir(outside)).toStrictEqual(['sentinel']);
});

test.each(UNCOMMITTED_FORMAT_CASES)('init refuses to replace $path absent from HEAD: $state', async (variant) => {
    using _install = spyOn(installers, 'installTools').mockResolvedValue(EMPTY_TOOL_INSTALL);
    const { path } = variant;
    await using sandbox = await createGitSandbox({ 'source.js': 'export const count = 1;\n' });
    await prepareUncommittedFormat(sandbox.path, variant);
    const before = await readTree(sandbox.path);
    const result = await runGspot(sandbox.path, ['init', '--configurations', 'javascript', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchObject({
        error: 'arguments',
        message: expect.stringContaining(path) as string,
    });
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});

test('after the Swift grammar fails verification, init advises gspot init, because gspot install fails without a gspot.toml', async () => {
    await using sandbox = await createGitSandbox({ 'App.swift': 'import Foo\n' }, { commit: true });
    await using cache = await testdir();
    using _request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.resolve(new Response('other bytes')), { preconnect: fetch.preconnect }),
    );
    const result = await runGspot(sandbox.path, ['init', '--json'], { XDG_CACHE_HOME: cache.path });
    expect(result.code, result.stdout + result.stderr).toBe(2);
    const { error, message } = JSON.parse(result.stdout) as { error: string; message: string };
    expect(error).toBe('install');
    expect(message).toContain('swift grammar');
    expect(message).toContain(`Run ${GSPOT_INIT} again`);
    expect(message).not.toContain(GSPOT_INSTALL);
});
