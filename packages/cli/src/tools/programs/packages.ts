import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Tool } from '#cli/types/manifests.ts';
import { findLocalPath } from '#cli/system/paths.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { PackageJson } from '#cli/types/parsers.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import type { InstalledDependency } from '#cli/types/tools.ts';
import { BIN_FOLDER_NAME } from '#cli/config/tools/programs.ts';
import { NODE_PROGRAM, GSPOT_FOLDER } from '#cli/config/system.ts';
import { sep, join, dirname, basename, relative } from 'node:path';
import { listProgramPaths } from '#cli/system/processes/programs.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';

function findCanonicalToolPath(root: string, relativePath: string): string | undefined {
    try {
        return openFiles(root).readCanonicalPath(relativePath);
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return undefined;
        throw error;
    }
}

/**
The read follows links only inside the repository. A path outside the tool project reads as no package.json, so a walk
up from a tool of the tool project reads nothing above that project.
*/
export function readToolProjectPackage(root: string, path: string): PackageJson | undefined {
    const relativePath = findLocalPath(root, path);
    if (relativePath === undefined || !(relativePath === GSPOT_FOLDER || relativePath.startsWith(`${GSPOT_FOLDER}/`)))
        return undefined;
    const target = findCanonicalToolPath(root, relativePath);
    if (target === undefined) return undefined;
    const nativeTarget = relative(root, target);
    const packagePath = sep === '/' ? nativeTarget : nativeTarget.split(sep).join('/');
    return readPackageJson(root, packagePath);
}

/**
List the words that start a tool. An npm tool of the tool project starts through Node at the script that its package
names, so a Windows run skips the .cmd shim and its short command line.
*/
export function readToolCommandPrefix(root: string, tool: Tool, path: string): string[] {
    const npm = tool.installers['npm'];
    const binFolder = join(root, GSPOT_PATHS.nodeModules, BIN_FOLDER_NAME);
    if (npm === undefined || dirname(path) !== binFolder) return [path];
    const packagePath = join(root, GSPOT_PATHS.nodeModules, npm.name, PACKAGE_JSON);
    const bin = readToolProjectPackage(root, packagePath)?.bin;
    const script = typeof bin === 'object' ? bin[tool.name] : bin;
    if (script === undefined) return [path];
    return [
        // npm tools start with the Node.js that runs gspot, or under Bun with the first Node.js on PATH.
        process.versions['bun'] === undefined
            ? process.execPath
            : (listProgramPaths(NODE_PROGRAM)[0] ?? process.execPath),
        join(dirname(packagePath), script),
    ];
}

export function findInstalledDependency(
    root: string,
    packageJsonPath: string,
    name: string,
): InstalledDependency | undefined {
    const require = createRequire(join(root, packageJsonPath));
    const path = require.resolve
        .paths(name)
        ?.map((folder) => join(folder, name, PACKAGE_JSON))
        .find((packagePath) => existsSync(packagePath));
    if (path === undefined) return undefined;
    // The package of a global install can sit outside the repository, so the read stays in the folder of the file. An
    // error names the file by its path from the repository root, or by its absolute path outside the repository.
    return {
        path,
        version: readPackageJson(dirname(path), basename(path), findLocalPath(root, path) ?? path)?.version,
    };
}
