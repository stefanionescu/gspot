import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import type { GitFile } from '#cli/types/repository.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { symlink, readFile, writeFile } from 'node:fs/promises';
import { UNREADABLE_HISTORY_MESSAGE } from '#cli/config/repository/revisions.ts';
import { createGitSandbox, prepareNestedRepository } from '#tests/setup/sandboxes/repositories.ts';
import { commitAll, runGitStep, readHeadCommit, writeIndexEntries } from '#tests/setup/system/git.ts';

import {
    INDEX_PATH,
    HASH_FORMATS,
    NTFS_PROTECTION_OFF,
    NON_UTF8_COMMITTED_FILE,
} from '#tests/config/repository/git.ts';
import {
    readHead,
    writeIndexTree,
    listRevisionFiles,
    listCommittedPaths,
    readCommittedTexts,
} from '#cli/repository/revisions/files.ts';

test('unborn history is empty, and a broken HEAD refuses committed history', async () => {
    await using sandbox = await createGitSandbox({});
    expect(await readHead(sandbox.path)).toBeUndefined();
    await writeFile(join(sandbox.path, '.git', 'HEAD'), 'broken');
    const historyError = await captureRejection(readHead(sandbox.path));
    expect(historyError).toMatchObject({ name: 'GspotError', code: 'git' });
});

test('the tree of the index is written while the user holds the index lock, and the lock and index stay as they were', async () => {
    await using sandbox = await createGitSandbox({ 'source.ts': 'export {};\n' }, { commit: true });
    await writeFile(join(sandbox.path, 'staged.ts'), 'export const staged = 1;\n');
    runGitStep(sandbox.path, ['add', 'staged.ts']);
    const index = await readFile(join(sandbox.path, '.git', 'index'));
    await writeFile(join(sandbox.path, '.git', 'index.lock'), 'held by git add');
    const tree = await writeIndexTree(sandbox.path);
    expect(runGitStep(sandbox.path, ['ls-tree', '--name-only', tree])).toBe('source.ts\nstaged.ts');
    expect(await readFile(join(sandbox.path, '.git', 'index.lock'), 'utf8')).toBe('held by git add');
    expect(await readFile(join(sandbox.path, '.git', 'index'))).toStrictEqual(index);
});

test('a revision lists the entries of its tree, with SHA-1 and SHA-256 hashes', async () => {
    for (const { format, hashLength } of HASH_FORMATS) {
        await using sandbox = await testdir({ blob: 'contents\n' });
        runGitStep(sandbox.path, ['init', '--quiet', `--object-format=${format}`]);
        const hash = runGitStep(sandbox.path, ['hash-object', '-w', 'blob']);
        const entries: GitFile[] = [
            { mode: '100755', hash, path: 'executable' },
            { mode: '100644', hash, path: INDEX_PATH },
            { mode: '120000', hash, path: 'link' },
            { mode: '160000', hash, path: 'submodule' },
        ];
        // Git for Windows refuses a quote or a line end in a path unless the NTFS protection is off.
        for (const { mode, path } of entries)
            runGitStep(sandbox.path, [
                ...NTFS_PROTECTION_OFF,
                'update-index',
                '--add',
                '--cacheinfo',
                mode,
                hash,
                path,
            ]);
        runGitStep(sandbox.path, ['commit', '--quiet', '--message', 'init']);
        const head = readHeadCommit(sandbox.path)!;
        expect(hash).toHaveLength(hashLength);
        expect(await listRevisionFiles(sandbox.path, { kind: 'commit', hash: head })).toStrictEqual(entries);
    }
});

test('committed paths leave out files that changed since the commit', async () => {
    await using sandbox = await createGitSandbox({ a: 'kept\n', b: 'kept\n' });
    const head = commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'b'), 'changed\n');
    expect(await listCommittedPaths(sandbox.path, ['a', 'b'], head)).toStrictEqual(new Set(['a']));
});

test("committed paths refuse a commit that Git cannot read, and give Git's reason after the advice", async () => {
    await using sandbox = await createGitSandbox({});
    const missing = '0'.repeat(40);
    const error = await captureRejection(listCommittedPaths(sandbox.path, ['a'], missing));
    expect(error).toMatchObject({ name: 'GspotError', code: 'git' });
    expect(error.message).toStartWith(`${UNREADABLE_HISTORY_MESSAGE}\nGit diff failed (exit 128): `);
    expect(error.message).toContain(missing);
});

test('an unmerged index refuses the index revision and names the path', async () => {
    await using sandbox = await createGitSandbox({ 'source.txt': 'working content\n' });
    writeIndexEntries(sandbox.path, 'source.txt', 'source.txt', [1, 2, 3]);
    const error = await captureRejection(listRevisionFiles(sandbox.path, { kind: 'index' }));
    expect(error).toMatchObject({ name: 'GspotError', code: 'git' });
    expect(error.message).toContain('source.txt');
});

test('a nested root lists only its own files for the index and a commit', async () => {
    await using sandbox = await createGitSandbox({});
    const { project } = await prepareNestedRepository(sandbox.path);
    const head = await readHead(project);
    const headFiles = await listRevisionFiles(project, { kind: 'commit', hash: head! });
    expect(headFiles.map((file) => file.path)).toStrictEqual(['source.txt']);
    const files = await listRevisionFiles(project, { kind: 'index' });
    expect(files.map((file) => file.path)).toStrictEqual(['source.txt']);
});

test('committed texts leave out a link even when its path is asked for', async () => {
    await using sandbox = await createGitSandbox({ 'target.txt': 'linked text\n' });
    await symlink('target.txt', join(sandbox.path, 'link'));
    const head = commitAll(sandbox.path);
    expect(await readCommittedTexts(sandbox.path, () => true, head)).toStrictEqual(
        new Map([['target.txt', 'linked text\n']]),
    );
    expect(await readCommittedTexts(sandbox.path, (path) => path === 'link', head)).toStrictEqual(new Map());
});

test('a committed text that is not UTF-8 is refused with its path and the advice to commit it as UTF-8', async () => {
    await using sandbox = await createGitSandbox(NON_UTF8_COMMITTED_FILE.files);
    const head = commitAll(sandbox.path);
    const error = await captureRejection(readCommittedTexts(sandbox.path, () => true, head));
    expect(error).toMatchObject({ name: 'GspotError', code: 'filesystem', message: NON_UTF8_COMMITTED_FILE.error });
});
