import which from 'which';
import { statSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import type { SpawnOptions } from '#cli/types/system.ts';
import { isInside, convertToPosixPath } from '#cli/system/paths.ts';
import { findPathKey, buildSpawnEnvironment, readEnvironmentVariable } from '#cli/system/environment.ts';
import { PATHEXT_DEFAULT, OUTSIDE_PROGRAMS, GIT_METADATA_NAME, EXECUTABLE_LAYOUTS } from '#cli/config/system.ts';

const programPaths = new Map<string, string>();

export const executableLayout = process.platform === 'win32' ? EXECUTABLE_LAYOUTS.windows : EXECUTABLE_LAYOUTS.posix;

function findRepositoryRoot(): string | undefined {
    for (let folder = process.cwd(); ; folder = dirname(folder)) {
        if (statSync(join(folder, GIT_METADATA_NAME), { throwIfNoEntry: false }) !== undefined) return folder;
        if (folder === dirname(folder)) return undefined;
    }
}

/**
Keep the paths outside the repository of the current folder. On Windows the program search starts in that folder, and a
committed program there can run in place of the installed one.
*/
export function filterOutsidePaths(paths: readonly string[], keptFolder?: string): string[] {
    const root = findRepositoryRoot();
    if (root === undefined) return [...paths];
    return paths.filter((path) => {
        const local = convertToPosixPath(relative(root, path));
        return !isInside(local) || (keptFolder !== undefined && local.startsWith(`${keptFolder}/`));
    });
}

/**
List the file names that can start the program, the bare name last. On Windows each extension of PATHEXT comes first,
so a command file such as eslint.cmd starts in place of the shell script beside it.
*/
export function listExecutableNames(name: string): string[] {
    if (process.platform !== 'win32') return [name];
    const extensions = (readEnvironmentVariable('PATHEXT') ?? PATHEXT_DEFAULT).split(';');
    return [...extensions.map((extension) => name + extension.toLowerCase()), name];
}

export function findProgram(name: string, searchPath?: string): string | undefined {
    const paths = which.sync(name, { all: true, nothrow: true, path: searchPath }) ?? [];
    const [path] = filterOutsidePaths(paths);
    return path;
}

export function findProgramCommand(
    command: readonly string[],
    env: SpawnOptions['env'],
): readonly string[] | undefined {
    const [name, ...commandArguments] = command as readonly [string, ...string[]];
    if (!OUTSIDE_PROGRAMS.has(name)) return command;
    const environment = buildSpawnEnvironment(env);
    const pathKey = findPathKey(environment);
    const searchPath = pathKey === undefined ? undefined : environment[pathKey];
    const key = JSON.stringify([name, process.cwd(), searchPath]);
    const path = programPaths.get(key) ?? findProgram(name, searchPath);
    if (path === undefined) return undefined;
    programPaths.set(key, path);
    return [path, ...commandArguments];
}
