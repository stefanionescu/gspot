import which from 'which';
import { statSync } from 'node:fs';
import { runTool } from '#cli/tools/run.ts';
import { remember } from '#cli/system/cache.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { NPM_BIN_FOLDER } from '#cli/config/tools/programs.ts';
import type { RunCache, FileSystem } from '#cli/types/system.ts';
import { isInFolder, readUnlessMissing } from '#cli/system/paths.ts';
import type { ProgramPaths, ExecutableSearch } from '#cli/types/tools.ts';
import { MISE_WHICH, MISE_LAUNCHER_FOLDER } from '#cli/config/tools/mise.ts';
import { MISE_PRESENCE, formatMiseFailure } from '#cli/tools/programs/mise.ts';
import { sep, join, dirname, basename, relative, isAbsolute } from 'node:path';
import { GSPOT_FOLDER, MISE_PROGRAM, PYTHON_ENVIRONMENT_FOLDER } from '#cli/config/system.ts';
import { executableLayout, listProgramPaths, listExecutableNames } from '#cli/system/processes/programs.ts';

function listSearchFolders(root: string, options: ExecutableSearch): string[] {
    const { folders: searchFolders, toolFolderKind } = options;
    if (toolFolderKind === 'npm') return [join(root, GSPOT_FOLDER, NPM_BIN_FOLDER)];
    if (toolFolderKind === 'python')
        return [join(join(root, GSPOT_PATHS.pythonEnvironment), executableLayout.environmentFolder)];
    return [...new Set(searchFolders)].flatMap((folder) => [
        join(folder, NPM_BIN_FOLDER),
        join(folder, PYTHON_ENVIRONMENT_FOLDER, executableLayout.environmentFolder),
    ]);
}

function isExecutablePresent(fileSystem: FileSystem, root: string, path: string): boolean {
    const nativePath = relative(root, path);
    const localPath = sep === '/' ? nativePath : nativePath.split(sep).join('/');
    if (!isInFolder(localPath, GSPOT_FOLDER)) return readUnlessMissing(() => statSync(path)) !== undefined;
    return readUnlessMissing(() => fileSystem.readCanonicalPath(localPath)) !== undefined;
}

async function listSystemExecutablePaths(
    root: string,
    name: string,
    options: { timeoutSeconds: number; toolCache: RunCache; cancelSignal?: AbortSignal | undefined },
): Promise<ProgramPaths> {
    const outside = new Set(listProgramPaths(name));
    // A tool folder of .gspot on the search path holds what gspot installs, so its programs count as well.
    const paths = (which.sync(name, { nothrow: true, all: true }) ?? []).filter((path) => {
        if (outside.has(path)) return true;
        const nativePath = relative(root, path);
        const localPath = sep === '/' ? nativePath : nativePath.split(sep).join('/');
        return isInFolder(localPath, GSPOT_FOLDER);
    });
    const selected = await Promise.all(
        paths.map(async (path): Promise<ProgramPaths> => {
            if (
                basename(dirname(path)) !== MISE_LAUNCHER_FOLDER ||
                !remember(
                    options.toolCache,
                    MISE_PRESENCE,
                    MISE_PROGRAM,
                    () => listProgramPaths(MISE_PROGRAM)[0] !== undefined,
                )
            )
                return { paths: [path] };
            const command = [MISE_PROGRAM, MISE_WHICH, name];
            const result = await runTool(command, {
                cwd: root,
                timeoutSeconds: options.timeoutSeconds,
                cancelSignal: options.cancelSignal,
            });
            options.cancelSignal?.throwIfAborted();
            const program = result.stdout.trim();
            if (result.code !== 0) return { paths: [], failure: formatMiseFailure(MISE_WHICH, result) };
            return { paths: program === '' ? [] : [program] };
        }),
    );
    return {
        paths: selected.flatMap((programs) => programs.paths),
        failure: selected.find((programs) => programs.failure !== undefined)?.failure,
    };
}

export function listRepositoryExecutablePaths(root: string, name: string, options: ExecutableSearch): string[] {
    if (isAbsolute(name)) return readUnlessMissing(() => statSync(name)) === undefined ? [] : [name];
    const fileSystem = openFileSystem(root);
    const paths = listSearchFolders(root, options).flatMap((folder) =>
        listExecutableNames(name).map((file) => join(folder, file)),
    );
    return paths.filter((path) => isExecutablePresent(fileSystem, root, path));
}

/**
List the executables with the name, in the order that gspot prefers. The system search path counts only when neither
mise nor the repository holds the executable. A mise shim on the search path gives the program that mise selects for
the repository, or nothing when mise selects none.
*/
export async function listExecutablePaths(
    root: string,
    name: string,
    options: ExecutableSearch & { timeoutSeconds: number; toolCache: RunCache; cancelSignal?: AbortSignal | undefined },
): Promise<ProgramPaths> {
    const found = listRepositoryExecutablePaths(root, name, options);
    if (isAbsolute(name) || options.toolFolderKind !== undefined) return { paths: found };
    const programs = (options.miseBinPaths ?? [])
        .flatMap((folder) => listExecutableNames(name).map((file) => join(folder, file)))
        .filter((path) => readUnlessMissing(() => statSync(path)) !== undefined);
    const managed = [...programs, ...found];
    if (managed.length > 0) return { paths: managed };
    return await listSystemExecutablePaths(root, name, options);
}
