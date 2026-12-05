import semver from 'semver';
import { posix } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { modify, applyEdits } from 'jsonc-parser/lib/esm/main.js';
import { splitIdentity } from '#cli/parsers/projects/lockfiles.ts';
import type { ToolPackageManagerName } from '#cli/types/repository.ts';
import type { Dependencies, LockedTarball } from '#cli/types/parsers.ts';
import { LOCKFILES, BUN_LOCKFILE } from '#cli/config/parsers/projects.ts';
import { bunPackageSchema, bunLockfileSchema } from '#cli/schemas/parsers.ts';
import { INTEGRITY, NPM_SETTING_PREFIX } from '#cli/config/tools/installers.ts';
import type { Lockfile, BunPackage, ToolProjectLockfileName } from '#cli/types/tools.ts';

import {
    isPinLocked,
    parseToolLockfile,
    listLockedTarballs,
    parseRootDependencies,
} from '#cli/parsers/projects/tool-lockfiles.ts';

function isStandardTarball(tarball: LockedTarball, environment: Record<string, string>): boolean {
    const { name, version, address, integrity } = tarball;
    if (semver.valid(version) === null || !INTEGRITY.test(integrity)) return false;
    const registry = findPackageRegistry(name, environment);
    if (registry === undefined) return false;
    const base = registry.endsWith('/') ? registry : `${registry}/`;
    const filename = posix.basename(name);
    return address === '' || address === new URL(`${name}/-/${filename}-${version}.tgz`, base).href;
}

function isStandardBunTarball(bunPackage: BunPackage, environment: Record<string, string>): boolean {
    const [identity, address, , integrity] = bunPackage;
    const [name, version] = splitIdentity(identity) ?? ['', ''];
    return isStandardTarball({ name, version, address, integrity }, environment);
}

/**
Find the registry that the package manager environment names for a package: the registry of its scope, or else the
root registry.
*/
export function findPackageRegistry(name: string, environment: Record<string, string>): string | undefined {
    const scope = name.startsWith('@') ? name.split('/', 1)[0] : undefined;
    const scopeRegistry = scope === undefined ? undefined : environment[`${NPM_SETTING_PREFIX}${scope}:registry`];
    return scopeRegistry ?? environment[`${NPM_SETTING_PREFIX}registry`];
}

export function stripBunRegistryUrls(lockfile: string, environment: Record<string, string>): string {
    const parsed = parseJsonFile(BUN_LOCKFILE, lockfile, bunLockfileSchema);
    let edited = lockfile;
    for (const [key, bunPackage] of Object.entries(parsed.packages)) {
        const npm = bunPackageSchema.safeParse(bunPackage);
        if (!npm.success || !isStandardBunTarball(npm.data, environment)) continue;
        edited = applyEdits(edited, modify(edited, ['packages', key, 1], '', {}));
    }
    return edited;
}

/**
Tell whether the tool lockfile locks the pins at their versions, and no other root development dependency.
*/
export function hasLockedNpmPins(
    packageManager: ToolPackageManagerName,
    lockfile: string,
    dependencies: Dependencies,
): boolean {
    const document = parseToolLockfile(selectLockfileName(packageManager), lockfile, packageManager);
    return (
        document !== undefined &&
        isDeepStrictEqual(parseRootDependencies(packageManager, document), dependencies) &&
        Object.entries(dependencies).every((pin) => isPinLocked(packageManager, document, pin))
    );
}

/**
Tell whether each package of the tool lockfile downloads from the registry that the package manager environment names
for it, at the standard tarball address.
*/
export function hasStandardNpmOrigins(
    packageManager: ToolPackageManagerName,
    lockfile: string,
    environment: Record<string, string>,
): boolean {
    const document = parseToolLockfile(selectLockfileName(packageManager), lockfile, packageManager);
    const tarballs = document === undefined ? undefined : listLockedTarballs(packageManager, document);
    return tarballs?.every((tarball) => isStandardTarball(tarball, environment)) === true;
}

export function selectLockfileName(packageManager: ToolPackageManagerName): ToolProjectLockfileName {
    return (
        LOCKFILES.filter((lockfile) => 'toolProject' in lockfile).find(
            (lockfile) => lockfile.packageManager === packageManager,
        ) as Extract<Lockfile, { toolProject: true }>
    ).file;
}

export function buildLockfilePath(packageManager: ToolPackageManagerName): string {
    return `${GSPOT_FOLDER}/${selectLockfileName(packageManager)}`;
}
