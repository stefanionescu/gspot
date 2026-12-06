import { YAMLError } from 'yaml';
import { isUtf8 } from 'node:buffer';
import { existsSync } from 'node:fs';
import { globSync } from 'tinyglobby';
import { remember } from '#cli/system/cache.ts';
import { GspotError } from '#cli/system/errors.ts';
import type { RunCache } from '#cli/types/system.ts';
import { compareText } from '#cli/system/text/order.ts';
import { listEnclosingFolders } from '#cli/system/paths.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { parseYamlFile } from '#cli/parsers/formats/yaml.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { listMatchingPaths } from '#cli/system/files/folders.ts';
import { workspaceGlobsSchema } from '#cli/schemas/repository.ts';
import { sep, join, posix, dirname, resolve, relative } from 'node:path';
import { readOptionalBytes, readContainedPath } from '#cli/system/files/reads.ts';
import { PnpmTool, RushTool, LernaTool, InvalidMonorepoError } from '@manypkg/tools';
import { listSourceFiles, readTsconfigProject } from '#cli/parsers/projects/tsconfig.ts';
import { readPackageJson, listInstalledDependencies } from '#cli/parsers/projects/dependencies.ts';
import { GLOB_EXCLUDE, DRIVE_LETTER, GLOB_EXCLUSION, PARENT_SEGMENT, FOLDER_CONTENTS } from '#cli/config/system.ts';

import {
    RUSH_FILE,
    LERNA_FILE,
    PNPM_WORKSPACE_FILE,
    LERNA_DEFAULT_PACKAGES,
    WORKSPACE_IGNORED_GLOBS,
} from '#cli/config/repository/projects.ts';

/**
List the folders that workspace globs match and that hold a package.json, as the workspace tools do. `workspaceFolder`
is the path of `root` from the repository root, and `file` is the workspace file in `root` that holds the globs. A glob
that leaves the repository from `workspaceFolder` is refused before the walk, so gspot reads no folder outside the
repository. The guard reads an absolute glob as written, and an exclusion without its `!`, because the walk also starts
in a parent folder that an exclusion names. The refusal names the glob as written and the workspace file. gspot reads
each package.json itself later, so a byte order mark, which Node accepts, does not stop the listing.
*/
function expandWorkspaceGlobs(root: string, workspaceFolder: string, file: string, globs: readonly string[]): string[] {
    for (const glob of globs) {
        const bare = glob.replace(GLOB_EXCLUSION, '');
        const path = posix.isAbsolute(bare) || DRIVE_LETTER.test(bare) ? bare : posix.join(workspaceFolder, bare);
        if (path.startsWith('/') || DRIVE_LETTER.test(path) || PARENT_SEGMENT.test(path))
            throw new GspotError(
                'filesystem',
                `Workspace glob ${glob} in ${posix.join(workspaceFolder, file)} leaves the repository. Remove it from the workspace list.`,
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
                const bytes = readOptionalBytes(root, PNPM_WORKSPACE_FILE, PNPM_WORKSPACE_FILE);
                const text = bytes === undefined || !isUtf8(bytes) ? undefined : bytes.toString('utf8');
                if (text === undefined) return [];
                const globs = parseYamlFile(PNPM_WORKSPACE_FILE, text, workspaceGlobsSchema).packages ?? [];
                return expandWorkspaceGlobs(root, workspaceFolder, PNPM_WORKSPACE_FILE, globs);
            },
        },
        {
            file: LERNA_FILE,
            isRoot: () => LernaTool.isMonorepoRootSync(root),
            list: () => {
                const bytes = readOptionalBytes(root, LERNA_FILE, LERNA_FILE);
                const text = bytes === undefined || !isUtf8(bytes) ? undefined : bytes.toString('utf8');
                if (text === undefined) return [];
                const globs = parseJsonFile(LERNA_FILE, text, workspaceGlobsSchema).packages ?? LERNA_DEFAULT_PACKAGES;
                return expandWorkspaceGlobs(root, workspaceFolder, LERNA_FILE, globs);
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
                    PACKAGE_JSON,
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
              fileNames: typescriptProject.config.fileNames.filter((file) => {
                  const nativePath = relative(root, file);
                  const filePath = sep === '/' ? nativePath : nativePath.split(sep).join('/');
                  return folder === '' || filePath === folder || filePath.startsWith(`${folder}/`);
              }),
          }).flatMap(
              (file) =>
                  ordered.find((path) => {
                      const nativePath = relative(root, file.fileName);
                      const filePath = sep === '/' ? nativePath : nativePath.split(sep).join('/');
                      return path === '' || filePath === path || filePath.startsWith(`${path}/`);
                  }) ?? [],
          );
}

export function listWorkspaceSources(cache: RunCache, scopePath: string, files: TrackedFile[]): string[] {
    const root = cache.root;
    const tracked = new Set(files.map((file) => file.path));
    const packageJsonPath = listEnclosingFolders(scopePath)
        .map((folder) => (folder === '' ? PACKAGE_JSON : `${folder}/${PACKAGE_JSON}`))
        .find((path) => tracked.has(path));
    if (packageJsonPath === undefined) return [];
    return remember(cache, WORKSPACE_SOURCES, JSON.stringify([root, packageJsonPath]), () => {
        const slash = packageJsonPath.lastIndexOf('/');
        const projectRoot = slash === -1 ? '' : packageJsonPath.slice(0, slash);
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
            const names = Object.keys({ ...listInstalledDependencies(packageJson), ...packageJson.peerDependencies });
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
                const owner = ordered.find(
                    (workspace) => workspace === '' || file.path === workspace || file.path.startsWith(`${workspace}/`),
                );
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
outside the repository is refused. A glob that leaves the repository is refused, and the refusal names the glob as
written and its workspace file. A package folder that resolves outside the repository, such as through a link, is
refused with the folder and its workspace file named.
*/
export function listWorkspaceMembers(cache: RunCache, workspaceFolder = ''): string[] {
    return remember(cache, WORKSPACE_MEMBERS, workspaceFolder, () => {
        const workspace = listWorkspacePackages(join(cache.root, workspaceFolder), workspaceFolder);
        if (workspace === undefined) return [];
        const entries = workspace.packages.filter((found) => found !== '' && found !== '.');
        for (const found of entries) {
            if (readContainedPath(cache.root, join(workspaceFolder, found)) === undefined) {
                const workspaceFile = workspaceFolder === '' ? workspace.file : `${workspaceFolder}/${workspace.file}`;
                throw new GspotError(
                    'filesystem',
                    `Workspace package ${found} in ${workspaceFile} leaves the repository. Remove it from the workspace list, or replace the link with a folder in the repository.`,
                );
            }
        }
        return entries.map((found) => {
            const nativePath = join(workspaceFolder, found);
            return sep === '/' ? nativePath : nativePath.split(sep).join('/');
        });
    });
}

/**
List the files that the `files` field of each package.json selects, as paths from the repository root. As npm reads
the field, an entry that starts with `!` is an exclusion, also before `(`, and an entry that names a folder selects its
contents. An entry that leaves its package folder is refused before the walk.
*/
export function listPackageFiles(root: string, packageJsonPaths: string[]): string[] {
    return packageJsonPaths.flatMap((path) => {
        const folder = dirname(path);
        const entries = readPackageJson(root, path)?.files ?? [];
        const included: string[] = [];
        const excluded: string[] = [];
        for (const entry of entries) {
            const isExcluded = entry.startsWith(GLOB_EXCLUDE);
            const pattern = isExcluded ? entry.slice(GLOB_EXCLUDE.length) : entry;
            const patterns = [pattern, `${pattern}${FOLDER_CONTENTS}`];
            if (patterns.some((each) => each.startsWith('/') || DRIVE_LETTER.test(each) || PARENT_SEGMENT.test(each)))
                throw new GspotError(
                    'filesystem',
                    `${entry} in ${path} leaves its package folder. Remove it from the files list.`,
                );
            (isExcluded ? excluded : included).push(...patterns);
        }
        return listMatchingPaths(join(root, folder), included, excluded).map((file) => {
            const nativePath = join(folder, file);
            return sep === '/' ? nativePath : nativePath.split(sep).join('/');
        });
    });
}
