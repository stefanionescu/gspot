import { posix } from 'node:path';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { isTable, findValueAt } from '#cli/system/tables.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { tryParseFile, parseFileFields } from '#cli/parsers/validation.ts';
import { splitIdentity, parsePnpmProjectLock } from '#cli/parsers/projects/lockfiles.ts';
import type { UvLockfile, Dependencies, MiseLockfile, LockedTarball } from '#cli/types/parsers.ts';

import {
    PNPM_PEER_START,
    NPM_PACKAGE_FOLDER,
    PNPM_ROOT_IMPORTER,
    LOCKFILE_WORKSPACE_KEYS,
} from '#cli/config/parsers/projects.ts';
import {
    uvLockfileSchema,
    bunPackageSchema,
    miseLockfileSchema,
    npmToolLockSchemas,
    npmToolPackageSchema,
    pnpmToolPackageSchema,
} from '#cli/schemas/parsers.ts';

function parseDevelopmentDependencies(
    packageManager: keyof typeof LOCKFILE_WORKSPACE_KEYS,
    workspace: unknown,
): Dependencies | undefined {
    if (!isTable(workspace)) return undefined;
    const dependencies = workspace['devDependencies'];
    if (dependencies === undefined) return {};
    if (!isTable(dependencies)) return undefined;
    const pins: Dependencies = {};
    for (const [dependency, value] of Object.entries(dependencies)) {
        const specifier = packageManager === 'pnpm' ? findValueAt(value, ['specifier']) : value;
        if (typeof specifier !== 'string') return undefined;
        pins[dependency] = specifier;
    }
    return pins;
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
        const identity = splitIdentity((key.startsWith('/') ? key.slice(1) : key).split(PNPM_PEER_START, 1).join(''));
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

export function parseMiseLockfile(path: string, text: string): MiseLockfile | undefined {
    return tryParseFile(() => parseTomlFile(path, text, miseLockfileSchema));
}

/**
Parse a uv lockfile, or return nothing when it does not parse or has a format version other than 1.
*/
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
Parse the lockfile of the npm tool project in the format of its package manager, or return nothing when it does not
parse.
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
    if (!isTable(workspaces)) return undefined;
    const rootKey = packageManager === 'pnpm' ? PNPM_ROOT_IMPORTER : '';
    let root: Dependencies = {};
    for (const [key, workspace] of Object.entries(workspaces)) {
        const dependencies = parseDevelopmentDependencies(packageManager, workspace);
        if (dependencies === undefined) return undefined;
        if (key === rootKey) root = dependencies;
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
Parse the name, version, download address, and integrity of a Bun package entry, or return nothing when the entry does
not parse or its identity holds no version.
*/
export function parseBunPackage(value: unknown): LockedTarball | undefined {
    const parsed = bunPackageSchema.safeParse(value);
    const identity = parsed.success ? splitIdentity(parsed.data[0]) : undefined;
    if (!parsed.success || identity === undefined) return undefined;
    const [, address, , integrity] = parsed.data;
    return { name: identity[0], version: identity[1], address, integrity };
}

/**
List the name, version, download address, and integrity of each package of a tool lockfile, or return nothing when a
package entry does not parse or names another package than its key.
*/
export function listLockedTarballs(
    packageManager: keyof typeof LOCKFILE_WORKSPACE_KEYS,
    document: Record<string, unknown>,
): LockedTarball[] | undefined {
    const readers = { bun: listBunTarballs, npm: listNpmTarballs, pnpm: listPnpmTarballs };
    const tarballs = readers[packageManager](document['packages'] as Record<string, unknown>);
    return tarballs.every((tarball) => tarball !== undefined) ? tarballs : undefined;
}
