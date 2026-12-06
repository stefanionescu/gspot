import { join } from 'node:path';
import { testdir } from 'testdirs';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import type { RunCache } from '#cli/types/system.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { listSubmodulePaths } from '#cli/repository/files/tracked.ts';
import { spawnBlockingCommand } from '#tests/setup/system/processes.ts';
import { rm, chmod, mkdir, symlink, writeFile } from 'node:fs/promises';
import { overrideEnvironment } from '#tests/setup/system/environment.ts';
import { DUBIOUS_GIT_ENVIRONMENT } from '#tests/config/repository/git.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { commitAll, runGitStep, writeIndexEntries } from '#tests/setup/system/git.ts';
import { readRepository, readRepositoryRoot, listRepositoryFiles } from '#cli/repository/read.ts';

test('inside Git, gspot takes the worktree root from a nested folder', async () => {
    await using sandbox = await createGitSandbox({ 'nested/source.ts': 'export {});\n' });

    expect(await readRepositoryRoot(join(sandbox.path, 'nested'))).toBe(sandbox.path);
});

test('a Git ownership refusal while finding the root stays a Git error', async () => {
    await using sandbox = await createGitSandbox({ 'source.txt': 'source\n' }, { commit: true });
    using _environment = overrideEnvironment(DUBIOUS_GIT_ENVIRONMENT);
    const refused = spawnBlockingCommand(['git', 'rev-parse', '--show-toplevel'], {
        cwd: sandbox.path,
        env: DUBIOUS_GIT_ENVIRONMENT,
    });
    const error = await captureRejection(readRepositoryRoot(sandbox.path));
    expect(error).toMatchObject({ name: 'GspotError', code: 'git' });
    expect(error.message).toContain(refused.stderr.trim());
});

test('a broken Git index is a Git error', async () => {
    await using sandbox = await testdir({ 'source.ts': 'export {};\n' });

    const cwd = sandbox.path;
    runGitStep(cwd, ['init']);
    runGitStep(cwd, ['add', 'source.ts']);
    const root = realpathSync(cwd);
    const { files } = await listRepositoryFiles({ root, sources: new Map(), texts: new WeakMap(), values: new Map() });
    expect(files.map((file) => file.path)).toStrictEqual(['source.ts']);
    await writeFile(join(cwd, '.git', 'index'), 'corrupt index');
    const cache: RunCache = { root, sources: new Map(), texts: new WeakMap(), values: new Map() };
    const error = await captureRejection(
        Promise.try(async () =>
            readRepository(cache, await listRepositoryFiles(cache), { generatedPaths: [], scopes: [] }),
        ),
    );
    expect(error).toMatchObject({ name: 'GspotError', code: 'git' });
});

test.skipIf(!isWindows)('on Windows the executable bit comes from the Git index', async () => {
    await using sandbox = await testdir({ 'indexed.sh': '#!/bin/sh\n', 'local.sh': '#!/bin/sh\n' });

    for (const commandArguments of [
        ['init', '-q'],
        ['add', '-A'],
        ['update-index', '--chmod=+x', 'indexed.sh'],
    ])
        runGitStep(sandbox.path, commandArguments);
    await chmod(join(sandbox.path, 'local.sh'), 0o700);
    const root = realpathSync(sandbox.path);
    const { files } = await listRepositoryFiles({ root, sources: new Map(), texts: new WeakMap(), values: new Map() });
    expect(files.map(({ path, executable }) => ({ path, executable }))).toStrictEqual([
        { path: 'indexed.sh', executable: true },
        { path: 'local.sh', executable: false },
    ]);
});

test('an unmerged index lists each stage and keeps the working file readable', async () => {
    await using sandbox = await createGitSandbox({ 'source.txt': 'working content\n' });

    writeIndexEntries(sandbox.path, 'source.txt', 'source.txt', [1, 2, 3]);
    const root = realpathSync(sandbox.path);
    const cache: RunCache = { root, sources: new Map(), texts: new WeakMap(), values: new Map() };
    const listing = await listRepositoryFiles(cache);
    const { index } = await readRepository(cache, listing, { generatedPaths: [], scopes: [] });
    expect(index.map(({ path, stage }) => ({ path, stage }))).toStrictEqual([
        { path: 'source.txt', stage: 1 },
        { path: 'source.txt', stage: 2 },
        { path: 'source.txt', stage: 3 },
    ]);
    expect(listing.files).toMatchObject([
        { path: 'source.txt', size: Buffer.byteLength('working content\n'), executable: false, isSymlink: false },
    ]);
});

test('the index keeps deleted tracked paths and encoded names and leaves out untracked files', async () => {
    const path = 'folder % café/file.env';
    await using sandbox = await createGitSandbox({ [path]: 'TOKEN=example', 'untracked.ts': 'export {};\n' });

    runGitStep(sandbox.path, ['add', '--', path]);
    await rm(join(sandbox.path, path));
    const root = realpathSync(sandbox.path);
    const cache: RunCache = { root, sources: new Map(), texts: new WeakMap(), values: new Map() };
    const { index } = await readRepository(cache, await listRepositoryFiles(cache), { generatedPaths: [], scopes: [] });
    expect(index.map((file) => file.path)).toStrictEqual([path]);
});

test('an invalid UTF-8 index name is reported separately from readable files', async () => {
    await using sandbox = await createGitSandbox({ 'valid.ts': 'export {};\n' });
    runGitStep(sandbox.path, ['add', 'valid.ts']);
    writeIndexEntries(sandbox.path, 'valid.ts', String.raw`"\377.ts"`, [0]);
    const root = realpathSync(sandbox.path);
    const cache: RunCache = { root, sources: new Map(), texts: new WeakMap(), values: new Map() };
    const listing = await listRepositoryFiles(cache);
    const { files, unreadablePaths } = await readRepository(cache, listing, { generatedPaths: [], scopes: [] });
    expect(files.map(({ path }) => path)).toStrictEqual(['valid.ts']);
    expect(unreadablePaths).toStrictEqual([String.raw`"\377.ts"`]);
});

test('a bare repository is refused with a Git error', async () => {
    await using sandbox = await testdir();
    runGitStep(sandbox.path, ['init', '--bare', '--quiet']);
    const error = await captureRejection(readRepositoryRoot(sandbox.path));
    expect(error).toMatchObject({ name: 'GspotError', code: 'git' });
});

test('a gitlink is a submodule path and not a tracked file', async () => {
    await using sandbox = await createGitSandbox({ 'source.txt': 'source\n' });
    await using outside = await testdir({ 'source.txt': 'outside source\n' });
    const commitId = commitAll(sandbox.path);
    const path = 'vendor/external project';
    runGitStep(sandbox.path, ['update-index', '--add', '--cacheinfo', `160000,${commitId},${path}`]);
    await mkdir(join(sandbox.path, 'vendor'));
    await symlink(outside.path, join(sandbox.path, path), 'dir');
    const root = realpathSync(sandbox.path);
    const cache: RunCache = { root, sources: new Map(), texts: new WeakMap(), values: new Map() };
    const listing = await listRepositoryFiles(cache);
    const { index, files } = await readRepository(cache, listing, { generatedPaths: [], scopes: [] });
    expect(listSubmodulePaths(index)).toStrictEqual([path]);
    expect(files.map((file) => file.path)).toStrictEqual(['source.txt']);
});
