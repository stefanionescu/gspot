import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import type { Tool } from '#cli/types/manifests.ts';
import { NODE_PROGRAM } from '#cli/config/system.ts';
import { hasErrorCode } from '#cli/system/errors.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { PackageJson } from '#cli/types/parsers.ts';
import { join, dirname, basename, relative } from 'node:path';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import type { InstalledDependency } from '#cli/types/tools.ts';
import { findProgram } from '#cli/system/processes/programs.ts';
import { isGspotPath } from '#cli/repository/files/ownership.ts';
import { labelPath, convertToPosixPath } from '#cli/system/paths.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { BIN_FOLDER_NAME, ROOT_FOLDER_NAME, PROJECT_DEPENDENCIES_MESSAGE } from '#cli/config/tools/programs.ts';

/**
Read a package.json of the tool project. The read follows links only inside the repository. A path outside the tool
project reads as no package.json, so a walk up from a tool of the tool project reads nothing above that project.
*/
export function readToolProjectPackage(root: string, path: string): PackageJson | undefined {
    const relativePath = convertToPosixPath(relative(root, path));
    if (!isGspotPath(relativePath)) return undefined;
    let target: string;
    try {
        target = openFiles(root).readCanonicalPath(relativePath);
    } catch (error) {
        if (hasErrorCode(error, 'ENOENT')) return undefined;
        throw error;
    }
    return readPackageJson(root, convertToPosixPath(relative(root, target)));
}

/**
Read a package.json by its absolute path, which can sit outside the repository, as the package of a global install
does. The read stays in the folder of the file. An error names the file by its path from the repository root, or by its
absolute path outside the repository.
*/
export function readPackageJsonAt(root: string, path: string): PackageJson | undefined {
    return readPackageJson(dirname(path), basename(path), labelPath(root, path));
}

/**
Select the Node.js that starts npm tools and reads the npm settings: the one that runs gspot, or under Bun the first
Node.js on PATH.
*/
export function selectNodePath(): string {
    return process.versions['bun'] === undefined ? process.execPath : (findProgram(NODE_PROGRAM) ?? process.execPath);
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
    return [selectNodePath(), join(dirname(packagePath), script)];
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
    return path === undefined ? undefined : { path, version: readPackageJsonAt(root, path)?.version };
}

/**
Ask for the npm dependencies of a scope, and name its folder, or the repository root for the root scope.
*/
export function formatMissingDependencies(scopePath: string): string {
    return PROJECT_DEPENDENCIES_MESSAGE.replace('{folder}', () => (scopePath === '' ? ROOT_FOLDER_NAME : scopePath));
}
