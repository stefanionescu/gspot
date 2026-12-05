import type { Files } from '#cli/types/system.ts';
import { setImmediate } from 'node:timers/promises';
import { openFiles } from '#cli/system/files/open.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { extractExtension } from '#cli/system/paths.ts';
import { preparePath } from '#cli/system/files/bounded.ts';
import { createCopyFolder } from '#cli/engine/copies/folders.ts';
import type { GitFile, Revision } from '#cli/types/repository.ts';
import { join, posix, dirname, resolve, basename } from 'node:path';
import { readIgnoredPaths } from '#cli/repository/files/gitignore.ts';
import { listRevisionFiles } from '#cli/repository/revisions/files.ts';
import { statSync, lstatSync, symlinkSync, realpathSync } from 'node:fs';
import { listPackageFiles } from '#cli/repository/projects/workspaces.ts';
import { NODE_MODULES, PYTHON_ENVIRONMENT_FOLDER } from '#cli/config/system.ts';
import { checkOutRevision, listUnchangedFiles } from '#cli/repository/revisions/copy.ts';
import type { RevisionCopy, RevisionDependencies } from '#cli/types/engine/tool-runs.ts';
import { copyDependencies, readDeclarationDependencies } from '#cli/engine/copies/dependencies.ts';
import { LOCKFILES, PACKAGE_JSON, PACKAGE_SWIFT, PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import { DEPENDENCY_FILES, DEPENDENCY_REVISION_NOTE, DECLARATION_CONFIG_EXTENSIONS } from '#cli/config/engine.ts';

function listDependencyFolders(installed: Files, projects: string[]): string[] {
    return projects.flatMap((path) => {
        const folder = dirname(path);
        if (basename(path) !== PACKAGE_JSON) return [];
        return installed.findStats(posix.join(folder, NODE_MODULES)) === undefined ? [] : [folder];
    });
}

function listUntrackedInstalls(copyRoot: string, folders: string[]): string[] {
    return folders
        .map((folder) => posix.join(folder, NODE_MODULES))
        .filter((path) => lstatSync(join(copyRoot, path), { throwIfNoEntry: false }) === undefined);
}

async function selectRevisionDependencies(
    root: string,
    copyRoot: string,
    { indexFiles, paths }: { indexFiles: GitFile[]; paths: string[] | undefined },
    cancelSignal?: AbortSignal,
): Promise<RevisionDependencies> {
    const installed = openFiles(root);
    const dependencyFiles = indexFiles.filter((indexFile) => {
        const name = basename(indexFile.path);
        const lockfile = LOCKFILES.find((each) => each.file === name);
        return DEPENDENCY_FILES.has(name) || name === PACKAGE_SWIFT || (lockfile !== undefined && 'copied' in lockfile);
    });
    const projects = dependencyFiles.map(({ path }) => path).filter((path) => DEPENDENCY_FILES.has(basename(path)));
    const folders = listDependencyFolders(installed, projects);
    const environments = projects
        .filter(
            (path) =>
                basename(path) === PYPROJECT_TOML &&
                installed.findStats(posix.join(dirname(path), PYTHON_ENVIRONMENT_FOLDER)) !== undefined,
        )
        .map((path) => dirname(path));
    const unchangedPaths = await listUnchangedFiles(
        root,
        installed,
        indexFiles.filter(
            (file) => dependencyFiles.includes(file) || DECLARATION_CONFIG_EXTENSIONS.has(extractExtension(file.path)),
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
    if (statSync(source, { throwIfNoEntry: false })?.isDirectory() !== true) return;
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
        const selected = await selectRevisionDependencies(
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
            root: copy.path,
            tree,
            ...(selected.dependencyNote !== undefined && { dependencyNote: selected.dependencyNote }),
        };
    } catch (error) {
        copy[Symbol.dispose]();
        throw error;
    }
}
