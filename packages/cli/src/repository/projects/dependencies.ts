import { posix } from 'node:path';
import { isUtf8 } from 'node:buffer';
import type { RunCache } from '#cli/types/system.ts';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { listEnclosingFolders } from '#cli/system/paths.ts';
import type { DependencyFile } from '#cli/types/parsers.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
import { GSPOT_FOLDER, INSTALLED_DEPENDENCY_FOLDERS } from '#cli/config/system.ts';
import { parseRequirements, DEPENDENCY_FILE_PARSERS } from '#cli/parsers/projects/dependencies.ts';
import { HOOK_PACKAGES, GSPOT_PACKAGES, REQUIREMENTS_FILE } from '#cli/config/repository/projects.ts';

/**
List the exact npm package names of the tools that the configurations declare. A package that a configuration detects
as a dependency, such as vitest, is left out: the project uses it, so it marks a real project.
*/
function listNpmToolNames(): Set<string> {
    const configurations = readConfigurations().values().toArray();
    const toolNames = configurations.flatMap(({ tools }) =>
        tools.flatMap((tool) => tool.installers['npm']?.name ?? []),
    );
    return new Set(toolNames).difference(new Set(configurations.flatMap(({ detect }) => detect.dependencies)));
}

async function readDependencyFile(cache: RunCache, file: TrackedFile): Promise<DependencyFile | undefined> {
    const parse = REQUIREMENTS_FILE.test(file.path)
        ? parseRequirements
        : DEPENDENCY_FILE_PARSERS.get(posix.basename(file.path));
    if (parse === undefined) return undefined;
    const bytes = readOptionalBytes(cache, file.path, file.path);
    const text = bytes === undefined || !isUtf8(bytes) ? undefined : bytes.toString('utf8');
    return text === undefined ? undefined : await tryParseFile(() => parse(file.path, text, cache));
}

export async function readDependencyFiles(cache: RunCache, files: TrackedFile[]): Promise<DependencyFile[]> {
    const dependencies: DependencyFile[] = [];
    for (const file of files) {
        if (
            file.kind !== 'source' ||
            file.path === GSPOT_FOLDER ||
            file.path.startsWith(`${GSPOT_FOLDER}/`) ||
            file.path.split('/').some((segment) => INSTALLED_DEPENDENCY_FOLDERS.has(segment))
        )
            continue;
        const dependencyFile = await readDependencyFile(cache, file);
        if (dependencyFile !== undefined) dependencies.push(dependencyFile);
    }
    return dependencies;
}

export function listUnparsedDependencyFiles(files: TrackedFile[], dependencyFiles: DependencyFile[]): string[] {
    const parsed = new Set(dependencyFiles.map(({ path }) => path));
    return files
        .filter(
            (file) =>
                file.kind === 'source' &&
                !(file.path === GSPOT_FOLDER || file.path.startsWith(`${GSPOT_FOLDER}/`)) &&
                !file.path.split('/').some((segment) => INSTALLED_DEPENDENCY_FOLDERS.has(segment)) &&
                DEPENDENCY_FILE_PARSERS.has(posix.basename(file.path)) &&
                !parsed.has(file.path),
        )
        .map(({ path }) => path);
}

export function listToolOnlyPackages(dependencyFiles: DependencyFile[]): Set<string> {
    const npmNames = listNpmToolNames();
    return new Set(
        dependencyFiles
            .filter((dependencyFile) => {
                if (dependencyFile.kind !== PACKAGE_JSON) return false;
                const names = Object.keys(dependencyFile.installed);
                return (
                    names.length > 0 &&
                    names.every(
                        (name) => npmNames.has(name) || HOOK_PACKAGES.has(name) || GSPOT_PACKAGES.includes(name),
                    )
                );
            })
            .map((dependencyFile) => dependencyFile.path),
    );
}

/**
Find the package.json of the scope folder, or of the nearest folder above it that holds one.
*/
export function findNearestPackageJson(
    dependencyFiles: DependencyFile[],
    scopePath: string,
): DependencyFile | undefined {
    const projects = new Map(
        dependencyFiles.filter((file) => file.kind === PACKAGE_JSON).map((file) => [file.path, file]),
    );
    return listEnclosingFolders(scopePath)
        .map((folder) => projects.get(posix.join(folder, PACKAGE_JSON)))
        .find((file) => file !== undefined);
}
