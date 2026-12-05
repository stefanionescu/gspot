import { YAMLError } from 'yaml';
import { existsSync } from 'node:fs';
import { globSync } from 'tinyglobby';
import { remember } from '#cli/system/cache.ts';
import { GspotError } from '#cli/system/errors.ts';
import type { RunCache } from '#cli/types/system.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { parseYamlFile } from '#cli/parsers/formats/yaml.ts';
import { stripGlobExclusion } from '#cli/system/patterns.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { workspaceGlobsSchema } from '#cli/schemas/repository.ts';
import { join, posix, dirname, resolve, relative } from 'node:path';
import { DRIVE_LETTER, FOLDER_CONTENTS } from '#cli/config/system.ts';
import { findReadableText, readContainedPath } from '#cli/system/files/reads.ts';
import { PnpmTool, RushTool, LernaTool, InvalidMonorepoError } from '@manypkg/tools';
import { listMatchingPaths, assertInsideFolder } from '#cli/system/files/folders.ts';
import { listSourceFiles, readTsconfigProject } from '#cli/parsers/projects/tsconfig.ts';
import { readPackageJson, listAllDependencies } from '#cli/parsers/projects/dependencies.ts';
import { isInFolder, convertToPosixPath, extractParentFolder, listEnclosingFolders } from '#cli/system/paths.ts';

import {
    RUSH_FILE,
    LERNA_FILE,
    PNPM_WORKSPACE_FILE,
    LERNA_DEFAULT_PACKAGES,
    WORKSPACE_IGNORED_GLOBS,
} from '#cli/config/repository/projects.ts';

/**
List the folders that workspace globs match and that hold a package.json, as the workspace tools do. `workspaceFolder`
is the path of `root` from the repository root. A glob that leaves the repository from `workspaceFolder` is refused
before the walk, so gspot reads no folder outside the repository. The guard reads an absolute glob as written, and an
exclusion without its `!`, because the walk also starts in a parent folder that an exclusion names. gspot reads each
package.json itself later, so a byte order mark, which Node accepts, does not stop the listing.
*/
function expandWorkspaceGlobs(root: string, workspaceFolder: string, globs: readonly string[]): string[] {
    for (const glob of globs) {
        const bare = stripGlobExclusion(glob);
        assertInsideFolder(
            posix.isAbsolute(bare) || DRIVE_LETTER.test(bare) ? bare : posix.join(workspaceFolder, bare),
        );
    }
    return globSync(globs, {
        cwd: root,
        onlyDirectories: true,
        ignore: WORKSPACE_IGNORED_GLOBS,
        expandDirectories: false,
    })
        .map((folder) => resolve(root, folder))
        .toSorted(compareText)
        .filter((folder) => existsSync(join(folder, PACKAGE_JSON)))
        .map((folder) => relative(root, folder));
}

/**
Run a call of the monorepo library that reads a workspace file. A malformed file makes the library throw a syntax
error from JSON, JSON5, or YAML, a type error for a value of the wrong shape, or, for a Rush project without a
package.json, an invalid monorepo error. Each of those names the file; any other error passes through.
*/
function readWorkspaceFile<Value>(file: string, read: () => Value): Value {
    try {
        return read();
    } catch (error) {
        if (
            !(error instanceof SyntaxError) &&
            !(error instanceof YAMLError) &&
            !(error instanceof TypeError) &&
            !(error instanceof InvalidMonorepoError)
        )
            throw error;
        throw new GspotError('filesystem', `${file} is not a valid workspace file: ${error.message}. Fix the file.`, {
            cause: error,
        });
    }
}

function listWorkspacePackages(
    root: string,
    workspaceFolder: string,
): { file: string; packages: string[] } | undefined {
    const packageJson = readPackageJson(root, PACKAGE_JSON);
    const sources = [
        {
            file: PNPM_WORKSPACE_FILE,
            isRoot: () => PnpmTool.isMonorepoRootSync(root),
            list: () => {
                const text = findReadableText(root, PNPM_WORKSPACE_FILE);
                if (text === undefined) return [];
                const globs = parseYamlFile(PNPM_WORKSPACE_FILE, text, workspaceGlobsSchema).packages ?? [];
                return expandWorkspaceGlobs(root, workspaceFolder, globs);
            },
        },
        {
            file: LERNA_FILE,
            isRoot: () => LernaTool.isMonorepoRootSync(root),
            list: () => {
                const text = findReadableText(root, LERNA_FILE);
                if (text === undefined) return [];
                const globs = parseJsonFile(LERNA_FILE, text, workspaceGlobsSchema).packages ?? LERNA_DEFAULT_PACKAGES;
                return expandWorkspaceGlobs(root, workspaceFolder, globs);
            },
        },
        {
            file: RUSH_FILE,
            isRoot: () => RushTool.isMonorepoRootSync(root),
            list: () =>
                readWorkspaceFile(RUSH_FILE, () => RushTool.getPackagesSync(root)).packages.map(
                    (found) => found.relativeDir,
                ),
        },
        {
            file: PACKAGE_JSON,
            isRoot: () => packageJson?.workspaces !== undefined,
            list: () => {
                const workspaces = packageJson?.workspaces ?? [];
                return expandWorkspaceGlobs(
                    root,
                    workspaceFolder,
                    Array.isArray(workspaces) ? workspaces : workspaces.packages,
                );
            },
        },
    ];
    const source = sources.find(({ file, isRoot }) => readWorkspaceFile(file, isRoot));
    return source === undefined ? undefined : { file: source.file, packages: source.list() };
}

const WORKSPACE_MEMBERS = Symbol('workspace members');
const WORKSPACE_SOURCES = Symbol('workspace sources');

function listWorkspaceImportFolders(cache: RunCache, folder: string, ordered: string[]): string[] {
    const root = cache.root;
    const typescriptProject = readTsconfigProject(root, folder, [], cache);
    return typescriptProject === undefined
        ? []
        : listSourceFiles(root, folder, cache, {
              ...typescriptProject.config,
              fileNames: typescriptProject.config.fileNames.filter((file) =>
                  isInFolder(convertToPosixPath(relative(root, file)), folder),
              ),
          }).flatMap(
              (file) =>
                  ordered.find((path) => isInFolder(convertToPosixPath(relative(root, file.fileName)), path)) ?? [],
          );
}

export function listWorkspaceSources(cache: RunCache, scopePath: string, files: TrackedFile[]): string[] {
    const root = cache.root;
    const tracked = new Set(files.map((file) => file.path));
    const packageJsonPath = listEnclosingFolders(scopePath)
        .map((folder) => joinScope(folder, PACKAGE_JSON))
        .find((path) => tracked.has(path));
    if (packageJsonPath === undefined) return [];
    return remember(cache, WORKSPACE_SOURCES, JSON.stringify([root, packageJsonPath]), () => {
        const projectRoot = extractParentFolder(packageJsonPath);
        const ordered = [...new Set([projectRoot, ...listWorkspaceMembers(cache)])].toSorted(
            (left, right) => right.length - left.length,
        );
        const packages = new Map(ordered.map((path) => [path, readPackageJson(root, posix.join(path, PACKAGE_JSON))]));
        const pending = [projectRoot];
        let index = 0;
        while (index < pending.length) {
            const folder = pending[index] as string;
            index += 1;
            const packageJson = packages.get(folder);
            if (packageJson === undefined)
                throw new GspotError(
                    'filesystem',
                    `The workspace package.json is missing: ${posix.join(folder, PACKAGE_JSON)}`,
                );
            const names = Object.keys(listAllDependencies(packageJson));
            const sources = listWorkspaceImportFolders(cache, folder, ordered);
            const dependencies = [...packages]
                .filter(([, dependency]) => dependency?.name !== undefined && names.includes(dependency.name))
                .map(([path]) => path);
            pending.push(...[...new Set([...sources, ...dependencies])].filter((path) => !pending.includes(path)));
        }
        const visited = new Set(pending);
        visited.delete(projectRoot);
        const selected = files
            .filter((file) => {
                const owner = ordered.find((workspace) => isInFolder(file.path, workspace));
                return owner !== undefined && visited.has(owner);
            })
            .map((file) => file.path);
        const packageJsonPaths = [...visited].map((path) => posix.join(path, PACKAGE_JSON));
        selected.push(...listPackageFiles(root, packageJsonPaths));
        return selected;
    });
}

/**
List the members of the workspace of the package in `workspaceFolder`, as paths from the root of the repository. The
run cache keeps the members of each workspace. npm and pnpm accept a member outside `workspaceFolder`, so only a member
outside the repository is refused. A glob that leaves the repository is refused, and the refusal names an absolute glob
as written and any other glob as a path from the root. A package folder that resolves outside the repository, such as
through a link, is refused with the folder and its
workspace file named.
*/
export function listWorkspaceMembers(cache: RunCache, workspaceFolder = ''): string[] {
    return remember(cache, WORKSPACE_MEMBERS, workspaceFolder, () => {
        const workspace = listWorkspacePackages(join(cache.root, workspaceFolder), workspaceFolder);
        if (workspace === undefined) return [];
        const entries = workspace.packages.filter((found) => found !== '' && found !== '.');
        for (const found of entries)
            if (readContainedPath(cache.root, join(workspaceFolder, found)) === undefined)
                throw new GspotError(
                    'filesystem',
                    `Workspace package ${found} in ${joinScope(workspaceFolder, workspace.file)} leaves the repository. Remove it from the workspace list, or replace the link with a folder in the repository.`,
                );
        return entries.map((found) => convertToPosixPath(join(workspaceFolder, found)));
    });
}

/**
Tell whether the workspace of the package in `workspaceFolder` lists `folder`. Both folders are paths from the root of
the repository.
*/
export function isWorkspaceMember(cache: RunCache, workspaceFolder: string, folder: string): boolean {
    return listWorkspaceMembers(cache, workspaceFolder).includes(folder);
}

export function listPackageFiles(root: string, packageJsonPaths: string[]): string[] {
    return packageJsonPaths.flatMap((path) => {
        const folder = dirname(path);
        const patterns = (readPackageJson(root, path)?.files ?? []).flatMap((pattern) => [
            pattern,
            pattern + FOLDER_CONTENTS,
        ]);
        return listMatchingPaths(join(root, folder), patterns).map((file) => convertToPosixPath(join(folder, file)));
    });
}
