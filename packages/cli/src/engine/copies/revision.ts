import { setImmediate } from 'node:timers/promises';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { preparePath } from '#cli/system/files/bounded.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { createCopyFolder } from '#cli/engine/copies/folders.ts';
import type { GitFile, Revision } from '#cli/types/repository.ts';
import { join, posix, dirname, resolve, basename } from 'node:path';
import { readIgnoredPaths } from '#cli/repository/files/gitignore.ts';
import { listRevisionFiles } from '#cli/repository/revisions/files.ts';
import { getExtension, readUnlessMissing } from '#cli/system/paths.ts';
import { statSync, lstatSync, symlinkSync, realpathSync } from 'node:fs';
import { listPackageFiles } from '#cli/repository/projects/workspaces.ts';
import type { RevisionCopy, RevisionDependencies } from '#cli/types/engine.ts';
import { NODE_MODULES, PYTHON_ENVIRONMENT_FOLDER } from '#cli/config/system.ts';
import { checkOutRevision, listUnchangedDependencies } from '#cli/repository/revisions/copy.ts';
import { LOCKFILES, PACKAGE_JSON, PACKAGE_SWIFT, PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import { DEPENDENCY_FILES, DEPENDENCY_REVISION_NOTE, DECLARATION_CONFIG_EXTENSIONS } from '#cli/config/engine.ts';

import {
    copyDependencies,
    listDependencyFolders,
    readDeclarationDependencies,
} from '#cli/engine/copies/dependencies.ts';

function listUntrackedInstalls(copyRoot: string, folders: string[]): string[] {
    return folders
        .map((folder) => posix.join(folder, NODE_MODULES))
        .filter((path) => readUnlessMissing(() => lstatSync(join(copyRoot, path))) === undefined);
}

async function readRevisionDependencies(
    root: string,
    copyRoot: string,
    { indexFiles, paths }: { indexFiles: GitFile[]; paths: string[] | undefined },
    cancelSignal?: AbortSignal,
): Promise<RevisionDependencies> {
    const fileSystem = openFileSystem(root);
    const dependencyFiles = indexFiles.filter((indexFile) => {
        const name = basename(indexFile.path);
        const lockfile = LOCKFILES.find((each) => each.file === name);
        return DEPENDENCY_FILES.has(name) || name === PACKAGE_SWIFT || (lockfile !== undefined && 'copied' in lockfile);
    });
    const projects = dependencyFiles.map(({ path }) => path).filter((path) => DEPENDENCY_FILES.has(basename(path)));
    const folders = listDependencyFolders(
        root,
        projects.filter((path) => basename(path) === PACKAGE_JSON).map((path) => posix.dirname(path)),
    );
    const environments = projects
        .filter((path) => {
            if (basename(path) !== PYPROJECT_TOML) return false;
            const environment = join(root, dirname(path), PYTHON_ENVIRONMENT_FOLDER);
            return readUnlessMissing(() => statSync(environment))?.isDirectory() === true;
        })
        .map((path) => dirname(path));
    const unchangedPaths = await listUnchangedDependencies(
        root,
        fileSystem,
        indexFiles.filter(
            (file) => dependencyFiles.includes(file) || DECLARATION_CONFIG_EXTENSIONS.has(getExtension(file.path)),
        ),
        cancelSignal,
    );
    const declarations = await readDeclarationDependencies(root, { indexFiles, unchangedPaths, paths }, cancelSignal);
    const artifacts = await readIgnoredPaths(
        root,
        listPackageFiles(
            root,
            projects.filter((path) => basename(path) === PACKAGE_JSON),
        ),
        cancelSignal,
    );
    const tracked = new Set(indexFiles.map(({ path }) => path));
    const untrackedArtifacts = artifacts.filter((path) => !tracked.has(path));
    const copied = [...folders, ...declarations.copies, ...untrackedArtifacts];
    const hasDependencyDrift =
        declarations.mismatched ||
        (copied.length + environments.length > 0 && dependencyFiles.some(({ path }) => !unchangedPaths.has(path)));
    const note = hasDependencyDrift ? { dependencyNote: DEPENDENCY_REVISION_NOTE } : {};
    const dependencies: string[] = [
        ...declarations.copies,
        ...untrackedArtifacts,
        ...listUntrackedInstalls(copyRoot, folders),
    ];
    return { dependencies, ...note };
}

function copyValePackages(root: string, copyRoot: string): void {
    const source = join(root, GSPOT_PATHS.valePackages);
    if (readUnlessMissing(() => statSync(source))?.isDirectory() !== true) return;
    const target = preparePath(realpathSync(resolve(copyRoot)), GSPOT_PATHS.valePackages);
    symlinkSync(source, target, 'junction');
}

/**
Writes a Git revision into a private copy and leaves the authored files alone. The copy has its own Git directory, so
Git commands use the copied revision.

@param root the top folder of the work tree.
@param source the revision to copy. The paths that the run checks, when the source names them, limit the ignored
declaration files that the copy reads to the tsconfig files whose folder holds one of them.
@param cancelSignal stops the copy.
*/
export async function copyRevision(root: string, source: Revision, cancelSignal?: AbortSignal): Promise<RevisionCopy> {
    const unreadablePaths: string[] = [];
    const indexFiles = await listRevisionFiles(root, source, cancelSignal, unreadablePaths);
    const copy = createCopyFolder(root);
    try {
        const tree = await checkOutRevision(root, copy.path, { source, files: indexFiles }, cancelSignal);
        copyValePackages(root, copy.path);
        const selected = await readRevisionDependencies(
            root,
            copy.path,
            { indexFiles, paths: source.paths },
            cancelSignal,
        );
        await copyDependencies({
            root,
            target: copy.path,
            dependencies: selected.dependencies,
            cancelSignal,
        });
        await setImmediate();
        cancelSignal?.throwIfAborted();
        return {
            ...copy,
            unreadablePaths,
            tree,
            ...(selected.dependencyNote !== undefined && { dependencyNote: selected.dependencyNote }),
        };
    } catch (error) {
        copy[Symbol.dispose]();
        throw error;
    }
}
