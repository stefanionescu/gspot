import { join } from 'node:path';
import { testdir } from 'testdirs';
import { existsSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { pathToFileURL } from 'node:url';
import { utimes, readFile, writeFile } from 'node:fs/promises';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { isMacos, isWindows } from '#tests/setup/system/platform.ts';
import { SHALLOW_CLONE_HELP } from '#cli/config/repository/revisions.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { readDefaultRef, readTreeStatus, readChangedPaths } from '#cli/repository/revisions/changes.ts';

test('the status of an unborn index lists its staged, unstaged, and untracked paths', async () => {
    await using sandbox = await createGitSandbox({ 'source.ts': 'export {};\n', 'notes.txt': 'draft\n' });

    runGitStep(sandbox.path, ['add', 'source.ts']);
    expect(await readTreeStatus(sandbox.path)).toStrictEqual({
        staged: ['source.ts'],
        unstaged: [],
        untracked: { paths: ['notes.txt'], unreadablePaths: [] },
        hasStagedChanges: true,
        hasUnstagedChanges: false,
    });
    await writeFile(join(sandbox.path, 'source.ts'), 'export const answer = 42;\n');
    const { unstaged } = await readTreeStatus(sandbox.path);
    expect(unstaged).toStrictEqual(['source.ts']);
});

// Windows and macOS refuse a file name that is not UTF-8.
test.skipIf(isWindows || isMacos)('an untracked name that is not UTF-8 is listed as unreadable', async () => {
    await using sandbox = await createGitSandbox({ 'source.ts': 'export {};\n' });
    await writeFile(Buffer.concat([Buffer.from(`${sandbox.path}/`), Buffer.from([0xff]), Buffer.from('.ts')]), '');
    const { untracked } = await readTreeStatus(sandbox.path);
    expect(untracked).toStrictEqual({ paths: ['source.ts'], unreadablePaths: [String.raw`"\377.ts"`] });
});

test('a status read leaves the index of a stat-dirty tree unwritten', async () => {
    await using sandbox = await createGitSandbox({ 'source.ts': 'export {};\n' }, { commit: true });
    const index = join(sandbox.path, '.git', 'index');
    const written = await readFile(index);
    await utimes(join(sandbox.path, 'source.ts'), new Date(0), new Date(0));
    const { unstaged } = await readTreeStatus(sandbox.path);
    expect(unstaged).toStrictEqual([]);
    expect(await readFile(index)).toStrictEqual(written);
});

test('staged and branch comparisons keep both paths of a rename across folders', async () => {
    await using sandbox = await createGitSandbox({ 'api/source.ts': 'export {};\n', 'web/kept.ts': 'export {};\n' });

    commitAll(sandbox.path);
    runGitStep(sandbox.path, ['mv', 'api/source.ts', 'web/source.ts']);
    const moved = await readTreeStatus(sandbox.path);
    expect(moved.staged).toStrictEqual(['api/source.ts', 'web/source.ts']);
    const changed = await readChangedPaths(sandbox.path, 'HEAD');
    expect(changed.paths).toStrictEqual(['api/source.ts', 'web/source.ts']);
});

test('a status read in a folder without Git is a Git error instead of an empty status', async () => {
    await using sandbox = await testdir();
    const error = await captureRejection(readTreeStatus(sandbox.path));
    expect(error).toMatchObject({ name: 'GspotError', code: 'git' });
});

test('a branch comparison refuses invalid references without reading them as options', async () => {
    await using sandbox = await createGitSandbox({ 'source.ts': 'export {};\n' });

    commitAll(sandbox.path);
    const changed = await readChangedPaths(sandbox.path, 'HEAD');
    expect(changed.paths).toStrictEqual([]);
    const error = await captureRejection(readChangedPaths(sandbox.path, 'missing-reference'));
    expect(error).toMatchObject({ name: 'GspotError', code: 'arguments' });
    expect(error.message).toContain('missing-reference');
    expect(error.message).toContain(runGitStep(sandbox.path, ['branch', '--show-current']));
    const mergeBaseError = await captureRejection(readChangedPaths(sandbox.path, '--output=outside.txt'));
    expect(mergeBaseError).toMatchObject({ name: 'GspotError', code: 'arguments' });
    expect(mergeBaseError.message).toContain('--output=outside.txt');
    expect(existsSync(join(sandbox.path, 'outside.txt'))).toBe(false);
    const blob = runGitStep(sandbox.path, ['rev-parse', 'HEAD:source.ts']);
    const blobError = await captureRejection(readChangedPaths(sandbox.path, blob));
    expect(blobError).toMatchObject({ name: 'GspotError', code: 'arguments' });
    expect(blobError.message).toContain(blob);
});

test('a new branch compares with the remote default without losing unpushed commits', async () => {
    await using sandbox = await createGitSandbox({ 'source.ts': 'export {};\n' });

    commitAll(sandbox.path);
    runGitStep(sandbox.path, ['commit', '--allow-empty', '-qm', 'Published']);
    const published = runGitStep(sandbox.path, ['rev-parse', 'HEAD']);
    runGitStep(sandbox.path, ['update-ref', 'refs/remotes/origin/main', published]);
    runGitStep(sandbox.path, ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main']);
    runGitStep(sandbox.path, ['checkout', '-qb', 'topic']);
    runGitStep(sandbox.path, ['commit', '--allow-empty', '-qm', 'Unpublished']);
    const compared = await readDefaultRef(sandbox.path, 'HEAD');
    expect(compared).toBe('refs/remotes/origin/main');
    const { commits } = await readChangedPaths(sandbox.path, compared);
    expect(commits).toStrictEqual([runGitStep(sandbox.path, ['rev-parse', 'HEAD'])]);
});

test('a branch comparison includes untracked files but excludes ignored files', async () => {
    await using sandbox = await createGitSandbox({ '.gitignore': 'ignored.ts\n', 'source.ts': 'export {};\n' });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'new.ts'), 'export const added = 1;\n');
    await writeFile(join(sandbox.path, 'ignored.ts'), 'export const ignored = 1;\n');
    const changed = await readChangedPaths(sandbox.path, 'HEAD');
    expect(changed.paths).toStrictEqual(['new.ts']);
});

test('without an upstream or origin/HEAD, the default branch is origin/main, then origin/master', async () => {
    await using sandbox = await createGitSandbox({ 'source.ts': 'export {};\n' }, { commit: true });
    runGitStep(sandbox.path, ['checkout', '--detach', '--quiet']);
    expect(await readDefaultRef(sandbox.path, 'HEAD')).toBe('');
    runGitStep(sandbox.path, ['update-ref', 'refs/remotes/origin/master', 'HEAD']);
    expect(await readDefaultRef(sandbox.path, 'HEAD')).toBe('refs/remotes/origin/master');
    runGitStep(sandbox.path, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
    expect(await readDefaultRef(sandbox.path, 'HEAD')).toBe('refs/remotes/origin/main');
});

test('an unknown base in a shallow clone says that the clone is shallow and how deep to fetch', async () => {
    await using sandbox = await testdir();
    const source = join(sandbox.path, 'source');
    runGitStep(sandbox.path, ['init', '-q', '-b', 'main', source]);
    await writeFile(join(source, 'source.ts'), 'export {};\n');
    commitAll(source);
    await writeFile(join(source, 'source.ts'), 'export const changed = 1;\n');
    commitAll(source);
    runGitStep(sandbox.path, ['clone', '-q', '--depth=1', pathToFileURL(source).href, 'checkout']);
    const error = await captureRejection(readChangedPaths(join(sandbox.path, 'checkout'), 'HEAD~1'));
    expect(error).toMatchObject({ name: 'GspotError', code: 'arguments' });
    expect(error.message).toContain('HEAD~1');
    expect(error.message).toContain(SHALLOW_CLONE_HELP);
});

test('a base hash that a clone lacks checks every file, and only a shallow clone names the fix', async () => {
    await using sandbox = await testdir();
    const source = join(sandbox.path, 'source');
    runGitStep(sandbox.path, ['init', '-q', '-b', 'main', source]);
    await writeFile(join(source, 'source.ts'), 'export {};\n');
    commitAll(source);
    await writeFile(join(source, 'source.ts'), 'export const changed = 1;\n');
    const base = commitAll(source);
    runGitStep(source, ['commit', '-q', '--amend', '-m', 'Rewritten']);
    runGitStep(sandbox.path, ['clone', '-q', '--depth=1', pathToFileURL(source).href, 'shallow']);
    runGitStep(sandbox.path, ['clone', '-q', pathToFileURL(source).href, 'deep']);
    const shallow = await readChangedPaths(join(sandbox.path, 'shallow'), base);
    expect(shallow.note).toContain(`base ${base} is not present in this clone.`);
    expect(shallow.note).toContain(SHALLOW_CLONE_HELP);
    const deep = await readChangedPaths(join(sandbox.path, 'deep'), base);
    expect(deep.note).toBe(`Checked every file: base ${base} is not present in this clone.`);
});

test('a base that shares no commit with HEAD in a shallow clone names the fix', async () => {
    await using sandbox = await testdir();
    const source = join(sandbox.path, 'source');
    runGitStep(sandbox.path, ['init', '-q', '-b', 'main', source]);
    await writeFile(join(source, 'source.ts'), 'export {};\n');
    commitAll(source);
    runGitStep(source, ['checkout', '-qb', 'topic']);
    runGitStep(source, ['commit', '--allow-empty', '-qm', 'Topic']);
    runGitStep(source, ['checkout', '-q', 'main']);
    runGitStep(source, ['commit', '--allow-empty', '-qm', 'Main']);
    const url = pathToFileURL(source).href;
    runGitStep(sandbox.path, ['clone', '-q', '--depth=1', '--no-single-branch', url, 'checkout']);
    const { note } = await readChangedPaths(join(sandbox.path, 'checkout'), 'origin/topic');
    expect(note).toContain('origin/topic and HEAD share no commit.');
    expect(note).toContain(SHALLOW_CLONE_HELP);
});
