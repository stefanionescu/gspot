import { GspotError } from '#cli/system/errors.ts';
import type { FileSystem } from '#cli/types/system.ts';
import { join, dirname, resolve, relative } from 'node:path';
import { readHead } from '#cli/repository/revisions/files.ts';
import type { GitFile, Revision } from '#cli/types/repository.ts';
import { SAMPLE_HOOK_SUFFIX } from '#cli/config/repository/setup.ts';
import { findLocalPath, readUnlessMissing } from '#cli/system/paths.ts';
import { runGit, readGitText, readGitSetting, writeHooksPath } from '#cli/repository/git/run.ts';
import { TRAILING_NEWLINE, GIT_PATH_ARGUMENTS, HOOKS_PATH_SETTING } from '#cli/config/repository/git.ts';
import { rmSync, statSync, chmodSync, mkdirSync, readdirSync, copyFileSync, writeFileSync } from 'node:fs';

import {
    GIT_SHALLOW_PATH,
    GIT_HASH_ARGUMENTS,
    GIT_INIT_ARGUMENTS,
    GIT_ALTERNATES_PATH,
    RAW_BLOB_ATTRIBUTES,
    GIT_CHECKOUT_ARGUMENTS,
    GIT_SET_HEAD_ARGUMENTS,
    GIT_RAW_ATTRIBUTES_PATH,
    GIT_WRITE_TREE_ARGUMENTS,
    GIT_EMPTY_INDEX_ARGUMENTS,
    GIT_HASH_FORMAT_ARGUMENTS,
    GIT_UNBORN_HEAD_ARGUMENTS,
    GIT_UPDATE_INDEX_ARGUMENTS,
} from '#cli/config/repository/revisions.ts';

async function createCopyRepository(
    root: string,
    copyRoot: string,
    source: Revision,
    cancelSignal: AbortSignal | undefined,
): Promise<void> {
    const [formatLine, gitStoreLine, shallowLine, head] = await Promise.all([
        readGitText(root, GIT_HASH_FORMAT_ARGUMENTS, { cancelSignal }),
        readGitText(root, [...GIT_PATH_ARGUMENTS, 'objects'], { cancelSignal }),
        readGitText(root, [...GIT_PATH_ARGUMENTS, 'shallow'], { cancelSignal }),
        readHead(root, cancelSignal),
    ]);
    const gitStore = gitStoreLine.replace(TRAILING_NEWLINE, '');
    const shallow = shallowLine.replace(TRAILING_NEWLINE, '');
    await readGitText(copyRoot, [...GIT_INIT_ARGUMENTS, `--object-format=${formatLine.trim()}`, copyRoot], {
        cancelSignal,
    });
    writeFileSync(join(copyRoot, GIT_ALTERNATES_PATH), `${gitStore}\n`);
    if (readUnlessMissing(() => statSync(shallow)) !== undefined)
        copyFileSync(shallow, join(copyRoot, GIT_SHALLOW_PATH));
    if (source.kind === 'index' && head !== undefined)
        await readGitText(copyRoot, [...GIT_SET_HEAD_ARGUMENTS, head], { cancelSignal });
    if (source.kind === 'commit')
        await readGitText(copyRoot, [...GIT_SET_HEAD_ARGUMENTS, source.hash], { cancelSignal });
}

async function writeCopyIndex(
    copyRoot: string,
    files: GitFile[],
    cancelSignal: AbortSignal | undefined,
): Promise<string> {
    const index = files.map((file) => `${file.mode} ${file.hash} 0\t${file.path}\0`).join('');
    await readGitText(copyRoot, GIT_EMPTY_INDEX_ARGUMENTS, { cancelSignal });
    await readGitText(copyRoot, GIT_UPDATE_INDEX_ARGUMENTS, { cancelSignal, stdin: index });
    const tree = await readGitText(copyRoot, GIT_WRITE_TREE_ARGUMENTS, { cancelSignal });
    return tree.replace(TRAILING_NEWLINE, '');
}

// The attributes last only for this checkout, because checks of the copy read the ones that the revision sets.
async function checkOutRawFiles(copyRoot: string, cancelSignal: AbortSignal | undefined): Promise<void> {
    const attributes = join(copyRoot, GIT_RAW_ATTRIBUTES_PATH);
    mkdirSync(dirname(attributes), { recursive: true });
    writeFileSync(attributes, RAW_BLOB_ATTRIBUTES);
    await readGitText(copyRoot, GIT_CHECKOUT_ARGUMENTS, { cancelSignal });
    rmSync(attributes);
}

async function copyGitFolderHooks(root: string, copyRoot: string): Promise<void> {
    const [sourceLine, targetLine] = await Promise.all([
        readGitText(root, [...GIT_PATH_ARGUMENTS, 'hooks'], { cancelSignal: undefined }),
        readGitText(copyRoot, [...GIT_PATH_ARGUMENTS, 'hooks'], { cancelSignal: undefined }),
    ]);
    const source = sourceLine.replace(TRAILING_NEWLINE, '');
    if (readUnlessMissing(() => statSync(source))?.isDirectory() !== true) return;
    const target = targetLine.replace(TRAILING_NEWLINE, '');
    mkdirSync(target, { recursive: true });
    for (const name of readdirSync(source)) {
        const stat = readUnlessMissing(() => statSync(join(source, name)));
        if (stat?.isFile() !== true || name.endsWith(SAMPLE_HOOK_SUFFIX)) continue;
        copyFileSync(join(source, name), join(target, name));
        chmodSync(join(target, name), stat.mode);
    }
}

/**
Make `copyRoot` a Git repository that holds the files of a revision of the repository at `root`, and write them out.
The copy reads the objects of the repository, so it stores no blob of its own.

@returns the tree of the copied index.
*/
export async function checkOutRevision(
    root: string,
    copyRoot: string,
    revision: { source: Revision; files: GitFile[] },
    cancelSignal?: AbortSignal,
): Promise<string> {
    await createCopyRepository(root, copyRoot, revision.source, cancelSignal);
    const tree = await writeCopyIndex(copyRoot, revision.files, cancelSignal);
    await checkOutRawFiles(copyRoot, cancelSignal);
    return tree;
}

/**
List the paths among `files` whose working-tree file holds the blob that the revision records.
*/
export async function listUnchangedDependencies(
    root: string,
    fileSystem: FileSystem,
    files: GitFile[],
    cancelSignal?: AbortSignal,
): Promise<Set<string>> {
    const present = files.filter(({ path }) => readUnlessMissing(() => statSync(join(root, path)))?.isFile() === true);
    for (const file of present) fileSystem.readCanonicalPath(file.path);
    const hashed = await runGit(root, GIT_HASH_ARGUMENTS, {
        stdin: present.map((file) => `${JSON.stringify(file.path)}\n`).join(''),
        cancelSignal,
    });
    if (hashed.code !== 0)
        throw new GspotError(
            'git',
            `Git cannot hash the working-tree dependency files: ${hashed.stderr.trim()}. Repair the repository before checking this revision.`,
        );
    const hashes = hashed.stdout.trim().split('\n');
    return new Set(present.filter((file, index) => hashes[index] === file.hash).map(({ path }) => path));
}

/**
Give a scan copy an unborn HEAD and the hooks that Git runs in the repository. The copy has a Git folder of its own, so
without the hooks the plan of init names no hook of the repository. A core.hooksPath inside the repository points the
copy at the same folder of its own checkout, which holds only the tracked files. A core.hooksPath outside the repository
stays absolute.
*/
export async function prepareScanCopy(root: string, copyRoot: string, cancelSignal: AbortSignal): Promise<void> {
    // With no commit behind the index, Git counts every tracked file as staged, so the secret scan reads every file.
    await readGitText(copyRoot, GIT_UNBORN_HEAD_ARGUMENTS, { cancelSignal });
    const hooksPath = await readGitSetting(root, HOOKS_PATH_SETTING);
    if (hooksPath === undefined) {
        await copyGitFolderHooks(root, copyRoot);
        return;
    }
    const hooksFolder = resolve(root, hooksPath);
    await writeHooksPath(
        copyRoot,
        findLocalPath(root, hooksFolder) === undefined ? hooksFolder : relative(root, hooksFolder),
        cancelSignal,
    );
}
