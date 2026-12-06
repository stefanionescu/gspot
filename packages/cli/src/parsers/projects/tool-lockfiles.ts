import { posix } from 'node:path';
import { findValueAt } from '#cli/system/tables.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { tryParseFile, parseFileFields } from '#cli/parsers/validation.ts';
import type { UvLockfile, Dependencies, LockedTarball } from '#cli/types/parsers.ts';
import { readBunIdentity, parsePnpmProjectLock } from '#cli/parsers/projects/lockfiles.ts';

import {
    uvLockfileSchema,
    bunPackageSchema,
    npmToolLockSchemas,
    npmToolPackageSchema,
    pnpmToolPackageSchema,
} from '#cli/schemas/parsers.ts';
import {
    PNPM_PEER_START,
    NPM_PACKAGE_FOLDER,
    PNPM_ROOT_IMPORTER,
    LOCKFILE_ROOT_IMPORTERS,
    LOCKFILE_WORKSPACE_KEYS,
} from '#cli/config/parsers/projects.ts';

/**
Read the specifier of each dependency in a table, or nothing when the value is not a table or a specifier is not a
string. pnpm writes each specifier in a table of its own.
*/
function readSpecifiers(
    packageManager: keyof typeof LOCKFILE_WORKSPACE_KEYS,
    dependencies: unknown,
): Dependencies | undefined {
    if (
        typeof dependencies !== 'object' ||
        dependencies === null ||
        Array.isArray(dependencies) ||
        dependencies instanceof Date
    )
        return undefined;
    const pins: Dependencies = {};
    const entries: Array<[string, unknown]> = Object.entries(dependencies);
    for (const [dependency, value] of entries) {
        const specifier = packageManager === 'pnpm' ? findValueAt(value, ['specifier']) : value;
        if (typeof specifier !== 'string') return undefined;
        pins[dependency] = specifier;
    }
    return pins;
}

function parseDevelopmentDependencies(
    packageManager: keyof typeof LOCKFILE_WORKSPACE_KEYS,
    workspace: unknown,
): Dependencies | undefined {
    if (typeof workspace !== 'object' || workspace === null || Array.isArray(workspace) || workspace instanceof Date)
        return undefined;
    const dependencies = findValueAt(workspace, ['devDependencies']);
    return dependencies === undefined ? {} : readSpecifiers(packageManager, dependencies);
}

function parseBunPackageName(key: string): string {
    const scope = posix.basename(posix.dirname(key));
    const name = posix.basename(key);
    return scope.startsWith('@') ? `${scope}/${name}` : name;
}

function listBunTarballs(packages: Record<string, unknown>): Array<LockedTarball | undefined> {
    return Object.entries(packages).map(([key, value]) => {
        const tarball = parseBunPackage(value);
        return tarball?.name === parseBunPackageName(key) ? tarball : undefined;
    });
}

function listNpmTarballs(packages: Record<string, unknown>): Array<LockedTarball | undefined> {
    return Object.entries(packages).flatMap(([key, lockedPackage]): Array<LockedTarball | undefined> => {
        if (!key.includes(NPM_PACKAGE_FOLDER)) return [];
        const name = key.slice(key.lastIndexOf(NPM_PACKAGE_FOLDER) + NPM_PACKAGE_FOLDER.length);
        const parsed = npmToolPackageSchema.safeParse(lockedPackage);
        if (!parsed.success) return [undefined];
        const { version, resolved = '', integrity, name: identity = name } = parsed.data;
        return [identity === name ? { name, version, address: resolved, integrity } : undefined];
    });
}

function listPnpmTarballs(packages: Record<string, unknown>): Array<LockedTarball | undefined> {
    return Object.entries(packages).map(([key, lockedPackage]) => {
        const locator = (key.startsWith('/') ? key.slice(1) : key).split(PNPM_PEER_START, 1).join('');
        // The version follows the name, and a scoped name starts with @.
        const separator = locator.indexOf('@', 1);
        const identity: [string, string] | undefined =
            separator === -1 ? undefined : [locator.slice(0, separator), locator.slice(separator + 1)];
        const parsed = pnpmToolPackageSchema.safeParse(lockedPackage);
        if (identity === undefined || !parsed.success) return undefined;
        const [name, version] = identity;
        const {
            name: installed = name,
            resolution: { tarball = '', integrity },
        } = parsed.data;
        return installed === name ? { name, version, address: tarball, integrity } : undefined;
    });
}

export function parseUvLockfile(path: string, text: string): UvLockfile | undefined {
    const parsed = tryParseFile(() => parseTomlFile(path, text, uvLockfileSchema));
    return parsed?.version === 1 ? parsed : undefined;
}

export function listPythonPackageAddresses(lockfile: UvLockfile): string[] {
    return lockfile.package
        .flatMap(({ source, sdist, wheels = [] }) => [
            source?.registry,
            sdist?.url,
            ...wheels.map((wheel) => wheel.url),
        ])
        .filter((address) => address !== undefined);
}

/**
Parse the lockfile of the npm tool project.
*/
export function parseToolLockfile(
    path: string,
    text: string,
    packageManager: keyof typeof LOCKFILE_WORKSPACE_KEYS,
): Record<string, unknown> | undefined {
    const schema = npmToolLockSchemas[packageManager];
    return tryParseFile(() =>
        packageManager === 'pnpm'
            ? parseFileFields<Record<string, unknown>>(path, parsePnpmProjectLock(path, text), schema)
            : parseJsonFile<Record<string, unknown>>(path, text, schema),
    );
}

/**
Return the specifiers of the root development dependencies of a tool lockfile, or nothing when the development
dependencies of any workspace do not parse.
*/
export function parseRootDependencies(
    packageManager: keyof typeof LOCKFILE_WORKSPACE_KEYS,
    document: Record<string, unknown>,
): Dependencies | undefined {
    const workspaces = document[LOCKFILE_WORKSPACE_KEYS[packageManager]];
    if (
        typeof workspaces !== 'object' ||
        workspaces === null ||
        Array.isArray(workspaces) ||
        workspaces instanceof Date
    )
        return undefined;
    let root: Dependencies = {};
    const entries: Array<[string, unknown]> = Object.entries(workspaces);
    for (const [key, workspace] of entries) {
        const dependencies = parseDevelopmentDependencies(packageManager, workspace);
        if (dependencies === undefined) return undefined;
        if (key === LOCKFILE_ROOT_IMPORTERS[packageManager]) root = dependencies;
    }
    return root;
}

export function isPinLocked(
    packageManager: keyof typeof LOCKFILE_WORKSPACE_KEYS,
    document: Record<string, unknown>,
    [name, version]: [string, string],
): boolean {
    const packages = document['packages'] as Record<string, unknown>;
    if (packageManager === 'bun') return findValueAt(packages, [name, '0']) === `${name}@${version}`;
    if (packageManager === 'npm') return findValueAt(packages, [`${NPM_PACKAGE_FOLDER}${name}`, 'version']) === version;
    const locked = findValueAt(document, ['importers', PNPM_ROOT_IMPORTER, 'devDependencies', name, 'version']);
    return (
        typeof locked === 'string' &&
        locked.split(PNPM_PEER_START, 1)[0] === version &&
        Object.hasOwn(packages, `${name}@${version}`)
    );
}

/**
Parse a Bun package entry, or return nothing when the entry does not parse or its identity holds no version.
*/
export function parseBunPackage(value: unknown): LockedTarball | undefined {
    const parsed = bunPackageSchema.safeParse(value);
    const identity = parsed.success ? readBunIdentity(parsed.data) : undefined;
    if (!parsed.success || identity === undefined) return undefined;
    const [, address, , integrity] = parsed.data;
    return { name: identity[0], version: identity[1], address, integrity };
}

/**
List the packages of a tool lockfile, or return nothing when a package entry does not parse or names another package
than its key.
*/
export function listLockedTarballs(
    packageManager: keyof typeof LOCKFILE_WORKSPACE_KEYS,
    document: Record<string, unknown>,
): LockedTarball[] | undefined {
    const readers = { bun: listBunTarballs, npm: listNpmTarballs, pnpm: listPnpmTarballs };
    const tarballs = readers[packageManager](document['packages'] as Record<string, unknown>);
    return tarballs.every((tarball) => tarball !== undefined) ? tarballs : undefined;
}
