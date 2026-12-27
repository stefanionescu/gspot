import { cp } from 'node:fs/promises';
import { openRunCache } from '#cli/system/cache.ts';
import type { RunCache } from '#cli/types/system.ts';
import type { GitFile } from '#cli/types/repository.ts';
import type { ParsedTsconfig } from '#cli/types/parsers.ts';
import { readIgnoredPaths } from '#cli/repository/files/gitignore.ts';
import { sep, join, posix, dirname, basename, relative } from 'node:path';
import type { CopyPlan, DeclarationDependencies } from '#cli/types/engine.ts';
import { JSCONFIG_FILE, TSCONFIG_FILE } from '#cli/config/parsers/projects.ts';
import { listSourceFiles, readLoadableTsconfig } from '#cli/parsers/projects/tsconfig.ts';
import { NODE_MODULES, DECLARATION_EXTENSIONS, PYTHON_ENVIRONMENT_FOLDER } from '#cli/config/system.ts';
import { isInFolder, getExtension, findLocalPath, splitSystemPath, readUnlessMissing } from '#cli/system/paths.ts';

import {
    statSync,
    constants,
    mkdirSync,
    existsSync,
    readdirSync,
    symlinkSync,
    type Dirent,
    copyFileSync,
    realpathSync,
} from 'node:fs';

function listUntrackedDeclarations(root: string, tracked: ReadonlySet<string>, paths: string[]): string[] {
    return paths.flatMap((path) => {
        const local = findLocalPath(root, path);
        if (local === undefined || tracked.has(local)) return [];
        return DECLARATION_EXTENSIONS.includes(getExtension(local)) ? [local] : [];
    });
}

function readDependencyTarget(plan: Pick<CopyPlan, 'root' | 'target'>, installed: string): string {
    const targetPath = realpathSync(installed);
    const local = findLocalPath(plan.root, targetPath);
    return local !== undefined && (local === '' || !splitSystemPath(local).includes(NODE_MODULES))
        ? join(plan.target, local)
        : targetPath;
}

function linkInstalledDependency(plan: Pick<CopyPlan, 'root' | 'target'>, child: string): void {
    const installed = join(plan.root, child);
    if (!existsSync(installed)) return;
    const destination = readDependencyTarget(plan, installed);
    if (!existsSync(destination)) return;
    const isFolder = statSync(destination).isDirectory();
    const output = join(plan.target, child);
    if (!isFolder && process.platform === 'win32') copyFileSync(destination, output, constants.COPYFILE_FICLONE);
    else symlinkSync(destination, output, isFolder ? 'junction' : 'file');
}

/**
Leave a hidden entry of node_modules out of the copy, such as a cache that a build in the copy writes into, unless
it holds an install of its own, which a tsconfig path can name.
*/
function isLinkedEntry(folder: string, entry: Dirent): boolean {
    if (entry.name === '.bin' || !entry.name.startsWith('.')) return true;
    return entry.isDirectory() && existsSync(join(folder, entry.name, NODE_MODULES));
}

function linkInstalledPackages(plan: Pick<CopyPlan, 'root' | 'target' | 'cancelSignal'>, path: string): void {
    const source = join(plan.root, path);
    mkdirSync(join(plan.target, path), { recursive: true });
    const dependencies = readdirSync(source, { withFileTypes: true }).filter((dependency) =>
        isLinkedEntry(source, dependency),
    );
    for (const dependency of dependencies) {
        plan.cancelSignal?.throwIfAborted();
        const child = join(path, dependency.name);
        const isPackageGroup =
            dependency.isDirectory() && (dependency.name === '.bin' || dependency.name.startsWith('@'));
        if (isPackageGroup) linkInstalledPackages(plan, child);
        else linkInstalledDependency(plan, child);
    }
}

function listCheckedTsconfigs(indexFiles: GitFile[], checkedPaths: string[] | undefined): GitFile[] {
    return indexFiles.filter(({ path }) => {
        const name = basename(path);
        if (name !== TSCONFIG_FILE && name !== JSCONFIG_FILE) return false;
        const folder = posix.dirname(path);
        return (
            checkedPaths?.some((checked) => {
                const tsconfigFolder = folder === '.' ? '' : folder;
                return isInFolder(checked, tsconfigFolder);
            }) !== false
        );
    });
}

function readMatchingTsconfig(
    cache: RunCache,
    path: string,
    unchangedPaths: ReadonlySet<string>,
): ParsedTsconfig | undefined {
    if (!unchangedPaths.has(path)) return undefined;
    const tsconfig = readLoadableTsconfig(cache.root, join(cache.root, path), cache);
    const changed = tsconfig?.tsconfigFiles.some((file) => {
        const relativePath = relative(cache.root, file);
        const local = sep === '/' ? relativePath : relativePath.split(sep).join('/');
        return !splitSystemPath(local).includes(NODE_MODULES) && !unchangedPaths.has(local);
    });
    return changed === true ? undefined : tsconfig;
}

/**
Check the target of a linked installation. A missing target or a cycle gives the tool no packages.
*/
export function hasInstalledDependencies(root: string, folder: string): boolean {
    try {
        return readUnlessMissing(() => statSync(join(root, folder, NODE_MODULES)))?.isDirectory() === true;
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ELOOP') return false;
        throw error;
    }
}

export function listDependencyFolders(root: string, projects: string[]): string[] {
    const folders = new Set(projects.map((project) => posix.normalize(project)));
    return [...folders].filter((folder) => hasInstalledDependencies(root, folder));
}

/**
Link the Python environment of each scope into a copy that holds its own tools, so that the checks of the copy read it.
The checks run uv with --no-sync, so the environment does not change.
*/
export function linkEnvironments(root: string, target: string, scopes: string[]): void {
    for (const scopePath of scopes) {
        const installed = join(root, scopePath, PYTHON_ENVIRONMENT_FOLDER);
        const output = join(target, scopePath, PYTHON_ENVIRONMENT_FOLDER);
        if (existsSync(installed) && !existsSync(output)) symlinkSync(installed, output, 'junction');
    }
}

export async function copyDependencies(
    plan: Pick<CopyPlan, 'root' | 'target' | 'dependencies' | 'cancelSignal'>,
): Promise<void> {
    const context = { ...plan, root: realpathSync(plan.root) };
    for (const path of plan.dependencies) {
        plan.cancelSignal?.throwIfAborted();
        if (basename(path) === NODE_MODULES) linkInstalledPackages(context, path);
        else {
            const target = join(plan.target, path);
            mkdirSync(dirname(target), { recursive: true });
            await cp(join(context.root, path), target, {
                recursive: true,
                verbatimSymlinks: true,
                mode: constants.COPYFILE_FICLONE,
                filter: () => {
                    plan.cancelSignal?.throwIfAborted();
                    return true;
                },
            });
        }
    }
}

/**
Lists the ignored declaration files that your own tsconfig needs. With checked paths, only the tsconfig files whose
folder holds one of them count, because the type-aware tools of the run read only those programs. With no checked
paths, every tsconfig counts.

@param cancelSignal stops the Git queries.
*/
export async function readDeclarationDependencies(
    root: string,
    {
        indexFiles,
        unchangedPaths,
        paths: checkedPaths,
    }: { indexFiles: GitFile[]; unchangedPaths: ReadonlySet<string>; paths: string[] | undefined },
    cancelSignal?: AbortSignal,
): Promise<DeclarationDependencies> {
    const tracked = new Set(indexFiles.map(({ path }) => path));
    const cache = openRunCache(root);
    let paths = new Set<string>();
    let isMismatched = false;
    for (const indexFile of listCheckedTsconfigs(indexFiles, checkedPaths)) {
        const tsconfig = readMatchingTsconfig(cache, indexFile.path, unchangedPaths);
        if (tsconfig === undefined) {
            isMismatched = true;
            continue;
        }
        const declarations = listUntrackedDeclarations(root, tracked, tsconfig.fileNames);
        const ignored = await readIgnoredPaths(root, declarations, cancelSignal);
        if (ignored.length === 0) continue;
        const selected = listUntrackedDeclarations(
            root,
            tracked,
            listSourceFiles(root, dirname(indexFile.path), cache, {
                ...tsconfig,
                fileNames: tsconfig.fileNames.filter((path) => findLocalPath(root, path) !== undefined),
            })
                .filter((source) => source.isDeclarationFile)
                .map((source) => source.fileName),
        );
        paths = paths.union(new Set(selected));
    }
    const selected = await readIgnoredPaths(root, [...paths], cancelSignal);
    return { copies: selected, mismatched: isMismatched };
}
