import { isTable } from '#cli/system/tables.ts';
import { join, resolve, relative } from 'node:path';
import type { RunCache } from '#cli/types/system.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { PACKAGE_JSON, TSCONFIG_FILE } from '#cli/config/parsers/projects.ts';
import { getPathsBase, readLoadableTsconfig } from '#cli/parsers/projects/tsconfig.ts';
import { IMPORT_CONDITIONS, LOCAL_PATH_PREFIX } from '#cli/config/configurations/javascript/projects.ts';

function findImportTarget(target: unknown): string | undefined {
    if (typeof target === 'string') return target;
    if (!isTable(target)) return undefined;
    for (const [condition, value] of Object.entries(target)) {
        if (!IMPORT_CONDITIONS.has(condition)) continue;
        const found = findImportTarget(value);
        if (found !== undefined) return found;
    }
    return undefined;
}

export function readPackageAliases(root: string, prefix: string): Record<string, string> {
    const aliases: Record<string, string> = {};
    const path = `${prefix}${PACKAGE_JSON}`;
    const packageJson = readPackageJson(root, path);
    const imports = packageJson?.imports === undefined ? [] : Object.entries(packageJson.imports);
    for (const [pattern, target] of imports) {
        const found = findImportTarget(target);
        if (found?.startsWith(LOCAL_PATH_PREFIX) !== true) continue;
        const alias = found.slice(LOCAL_PATH_PREFIX.length);
        aliases[pattern] = `${prefix}${alias}`;
    }
    return aliases;
}

/**
Resolve package imports and TypeScript paths for one scope. TypeScript paths win, and a tsconfig that fails to load
adds none.
*/
export function readScopeAliases(root: string, scopePath: string, cache: RunCache): Record<string, string> {
    const prefix = joinScope(scopePath, '');
    const aliases = readPackageAliases(root, prefix);
    const config = readLoadableTsconfig(root, join(root, prefix, TSCONFIG_FILE), cache);
    if (config?.options.paths === undefined) return aliases;
    const base = getPathsBase(config.options);
    for (const [pattern, targets] of Object.entries(config.options.paths)) {
        const target = targets[0];
        if (target === undefined) continue;
        const alias = convertToPosixPath(relative(root, resolve(base, target)));
        aliases[pattern] = alias;
    }
    return aliases;
}
