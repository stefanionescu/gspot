import { join, posix } from 'node:path';
import { statSync, lstatSync } from 'node:fs';
import { compareText } from '#cli/system/text/order.ts';
import { readContainedPath } from '#cli/system/files/reads.ts';
import { isInFolder, readUnlessMissing } from '#cli/system/paths.ts';
import { GITLINK_MODE, GIT_FILE_MODES } from '#cli/config/repository/files.ts';
import type { Repository, ListedFile, GitIndexFile } from '#cli/types/repository.ts';

import {
    EXECUTABLE_BITS,
    EXECUTABLE_FILE,
    MISSING_PATH_CODES,
    INSTALLED_DEPENDENCY_FOLDERS,
} from '#cli/config/system.ts';

function statLinkTarget(link: ListedFile, target: string | undefined): ListedFile | undefined {
    if (target === undefined) return undefined;
    const stat = statSync(target);
    return stat.isFile() ? { ...link, size: stat.size } : undefined;
}

function readSymlinkFile(root: string, path: string, { isTracked }: { isTracked: boolean }): ListedFile | undefined {
    const link = { path, size: 0, executable: false, isSymlink: true };
    let target: string | undefined;
    try {
        target = readContainedPath(root, path);
    } catch (error) {
        if (
            ![...MISSING_PATH_CODES, 'ELOOP'].some(
                (code) => error instanceof Error && 'code' in error && error.code === code,
            )
        )
            throw error;
        return isTracked ? link : undefined;
    }
    return statLinkTarget(link, target);
}

function readListedFile(
    root: string,
    path: string,
    { executables, tracked }: { executables: ReadonlySet<string> | undefined; tracked: ReadonlySet<string> },
): ListedFile | undefined {
    const stat = readUnlessMissing(() => lstatSync(join(root, path)));
    if (stat === undefined) return undefined;
    if (stat.isSymbolicLink()) {
        if (INSTALLED_DEPENDENCY_FOLDERS.has(posix.basename(path))) return undefined;
        const slash = path.lastIndexOf('/');
        const folder = slash === -1 ? '' : path.slice(0, slash);
        return folder.split('/').some((segment) => INSTALLED_DEPENDENCY_FOLDERS.has(segment))
            ? { path, size: stat.size, executable: false, isSymlink: true }
            : readSymlinkFile(root, path, { isTracked: tracked.has(path) });
    }
    if (!stat.isFile()) return undefined;
    const isExecutable = executables === undefined ? (stat.mode & EXECUTABLE_BITS) !== 0 : executables.has(path);
    return { path, size: stat.size, executable: isExecutable, isSymlink: false };
}

export function listSubmodulePaths(indexFiles: GitIndexFile[]): string[] {
    return [
        ...new Set(
            indexFiles.filter((indexFile) => indexFile.mode === GITLINK_MODE).map((indexFile) => indexFile.path),
        ),
    ].toSorted((left, right) => compareText(left, right));
}

export function listTrackedFiles(root: string, index: GitIndexFile[], untracked: string[]): ListedFile[] {
    const tracked = new Set(index.map((indexFile) => indexFile.path));
    const paths = [...tracked, ...untracked];
    const submodules = listSubmodulePaths(index);
    const executables =
        process.platform === 'win32'
            ? new Set(
                  index
                      .filter(
                          (indexFile) =>
                              indexFile.mode !== GITLINK_MODE && GIT_FILE_MODES[indexFile.mode] === EXECUTABLE_FILE,
                      )
                      .map((indexFile) => indexFile.path),
              )
            : undefined;
    return [...new Set(paths)]
        .filter((path) => submodules.every((module) => !isInFolder(path, module)))
        .toSorted((a, b) => compareText(a, b))
        .map((path) => readListedFile(root, path, { executables, tracked }))
        .filter((file) => file !== undefined);
}

// Before the first git add, choose project tools from the files on disk. Once the index has
// entries, an untracked lockfile or package manifest must not change that choice.
export function listProjectPaths({ index, files }: Pick<Repository, 'index' | 'files'>): string[] {
    const paths = index.map(({ path }) => path);
    if (paths.length > 0) return paths;
    return files.map(({ path }) => path);
}
