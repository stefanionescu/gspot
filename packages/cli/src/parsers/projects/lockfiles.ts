import { posix } from 'node:path';
import { parseSyml } from '@yarnpkg/parsers';
import { GspotError } from '#cli/system/errors.ts';
import type { RunCache } from '#cli/types/system.ts';
import { listEnclosingFolders } from '#cli/system/paths.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { parseFileFields } from '#cli/parsers/validation.ts';
import { isTable, findValueAt } from '#cli/system/tables.ts';
import { parseYamlDocuments } from '#cli/parsers/formats/yaml.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { LINE_BREAK, REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import { listInstalledDependencies } from '#cli/parsers/projects/dependencies.ts';
import type { LockfileName, FoundLockfile } from '#cli/types/parsers/projects.ts';

import {
    bunLockfileSchema,
    npmLockfileSchema,
    yarnPackageSchema,
    configTableSchema,
    pnpmLockfileSchema,
    importerSectionsSchema,
    dependencySectionsSchema,
} from '#cli/schemas/parsers.ts';
import {
    UV_LOCKFILE,
    BUN_LOCKFILE,
    PACKAGE_JSON,
    PNPM_PEER_START,
    NPM_PACKAGE_FOLDER,
    PNPM_ROOT_IMPORTER,
    LOCKFILE_URL_FIELDS,
    YARN_CLASSIC_HEADER,
    JAVASCRIPT_LOCKFILES,
    YARN_CLASSIC_PROPERTY,
    type IMPORTER_LOCKFILES,
} from '#cli/config/parsers/projects.ts';

function parseNpmVersions(path: string, text: string, folder: string): Map<string, string> {
    const { packages } = parseJsonFile(path, text, npmLockfileSchema);
    const sections = importerSectionsSchema.parse(packages[folder]);
    const specifiers = new Map(
        Object.entries(listInstalledDependencies(sections)).flatMap((dependency) => parseSpecifier(dependency)),
    );
    return new Map(
        specifiers.keys().flatMap((name): Array<[string, string]> => {
            const version = listEnclosingFolders(folder)
                .map((base) => packages[posix.join(base, NPM_PACKAGE_FOLDER, name)]?.version)
                .find((lockedVersion) => lockedVersion !== undefined);
            return version === undefined ? [] : [[name, version]];
        }),
    );
}

function parseBunVersions(path: string, text: string, folder: string): Map<string, string> {
    const lockfile = parseJsonFile(path, text, bunLockfileSchema);
    const sections = importerSectionsSchema.parse(lockfile.workspaces[folder]);
    const importer = typeof sections['name'] === 'string' ? sections['name'] : folder;
    const specifiers = new Map(
        Object.entries(listInstalledDependencies(sections)).flatMap((dependency) => parseSpecifier(dependency)),
    );
    return new Map(
        specifiers.keys().flatMap((name): Array<[string, string]> => {
            const version = readBunIdentity(
                lockfile.packages[posix.join(importer, name)] ?? lockfile.packages[name],
            )?.[1];
            return version === undefined ? [] : [[name, version]];
        }),
    );
}

function parsePnpmVersions(path: string, text: string, folder: string): Map<string, string> {
    const { importers } = parseFileFields(path, parsePnpmProjectLock(path, text), pnpmLockfileSchema);
    const sections = importerSectionsSchema.parse(importers[folder === '' ? PNPM_ROOT_IMPORTER : folder]);
    return new Map(
        Object.entries(listInstalledDependencies(sections)).flatMap(([name, locked]): Array<[string, string]> => {
            const version = findValueAt(locked, ['version']) ?? locked;
            return typeof version === 'string' ? [[name, version.split(PNPM_PEER_START, 1).join('')]] : [];
        }),
    );
}

function parseYarnVersions(path: string, text: string, specifiers: Map<string, string>): Map<string, string> {
    const packages = Object.entries(parseYarnLockfile(path, text));
    const versions = [...specifiers].flatMap(([name, specifier]): Array<[string, string]> => {
        const descriptors = new Set([`${name}@${specifier}`, `${name}@npm:${specifier}`]);
        const found = packages.find(([keys]) => keys.split(',').some((key) => descriptors.has(key.trim())));
        const parsed = yarnPackageSchema.safeParse(found?.[1]);
        return parsed.success && parsed.data.version !== undefined ? [[name, parsed.data.version]] : [];
    });
    return new Map(versions);
}

function parseYarnLockfile(path: string, text: string): Record<string, unknown> {
    let parsed: unknown;
    try {
        parsed = parseSyml(YARN_CLASSIC_PROPERTY.test(text) ? YARN_CLASSIC_HEADER + text : text);
    } catch (error) {
        throw new GspotError('parse', `${path} is not valid Yarn lock syntax. Fix the lockfile.`, { cause: error });
    }
    return parseFileFields(path, parsed, configTableSchema);
}

function parseLockfileDocument(path: string, text: string): unknown {
    const name = posix.basename(path);
    if (name === 'yarn.lock') return parseYarnLockfile(path, text);
    if (name.endsWith('.yaml')) return parsePnpmProjectLock(path, text);
    return name === UV_LOCKFILE ? parseTomlFile(path, text) : parseJsonFile(path, text);
}

function listUrlChildren(value: unknown): Array<[string, unknown]> {
    if (Array.isArray(value)) return (value as unknown[]).map((field) => ['', field]);
    if (typeof value !== 'object' || value === null || value instanceof Date) return [];
    return Object.entries(value);
}

function listBunUrls(document: unknown): string[] {
    const packages = findValueAt(document, ['packages']);
    if (!isTable(packages)) return [];
    const records: unknown[] = Object.values(packages);
    return records.flatMap((record): string[] => {
        if (!Array.isArray(record)) return [];
        return [readBunIdentity(record)?.[1], record[1]].filter(
            (value): value is string => typeof value === 'string' && URL.canParse(value),
        );
    });
}

function listDownloadFields(value: unknown) {
    const urls: string[] = [];
    const children: unknown[] = [];
    for (const [key, field] of listUrlChildren(value)) {
        if (typeof field === 'string' && LOCKFILE_URL_FIELDS.includes(key)) {
            // The version follows the name, and a scoped name starts with @.
            const separator = field.indexOf('@', 1);
            const identity = separator === -1 ? undefined : field.slice(separator + 1);
            urls.push(identity !== undefined && URL.canParse(identity) ? identity : field);
        }
        children.push(field);
    }
    return { urls, children };
}

/**
Read the name and the version of a package of a Bun lockfile from its identity, the first field of its record. The
version follows the name, and a scoped name starts with @.
*/
export function readBunIdentity(record: unknown): [string, string] | undefined {
    const identity: unknown = Array.isArray(record) ? record[0] : undefined;
    if (typeof identity !== 'string') return undefined;
    const separator = identity.indexOf('@', 1);
    return separator === -1 ? undefined : [identity.slice(0, separator), identity.slice(separator + 1)];
}

export function parseSpecifier([name, value]: [string, unknown]): Array<[string, string]> {
    if (typeof value === 'string') return [[name, value]];
    const specifier = findValueAt(value, ['specifier']);
    return typeof specifier === 'string' ? [[name, specifier]] : [];
}

/**
Parse the project lock of a pnpm lockfile. pnpm 12, and pnpm 11 with devEngines.packageManager, write the lock of the
package manager itself as a first YAML document, and the project lock after it. Both documents hold importers.
*/
export function parsePnpmProjectLock(path: string, text: string): unknown {
    const documents = parseYamlDocuments(path, text);
    return (
        documents.findLast(
            (document) => typeof document === 'object' && document !== null && Object.hasOwn(document, 'importers'),
        ) ?? documents.at(-1)
    );
}

export const SPECIFIER_PARSERS: Readonly<
    Record<(typeof IMPORTER_LOCKFILES)[number], (path: string, text: string) => Array<[string, unknown]>>
> = {
    'package-lock.json': (path, text) =>
        Object.entries(parseJsonFile(path, text, npmLockfileSchema).packages).filter(
            ([key]) => !key.includes(NPM_PACKAGE_FOLDER),
        ),
    'bun.lock': (path, text) => Object.entries(parseJsonFile(path, text, bunLockfileSchema).workspaces),
    'pnpm-lock.yaml': (path, text) =>
        Object.entries(parseFileFields(path, parsePnpmProjectLock(path, text), pnpmLockfileSchema).importers),
};

export function findNearestLockfile<Name extends string>(
    cache: RunCache,
    folder: string,
    lockfiles: readonly Name[],
): FoundLockfile<Name> | undefined {
    for (const base of listEnclosingFolders(folder)) {
        for (const lockfile of lockfiles) {
            const path = posix.join(base, lockfile);
            const bytes = readOptionalBytes(cache, path, path);
            const text = bytes === undefined ? undefined : decodeCachedText(cache, bytes, path);
            if (text !== undefined) return { lockfile, path, base, text };
        }
    }
    return undefined;
}

/**
Read the versions that a lockfile, as findNearestLockfile found it, resolves for the package in a folder.
*/
export function readLockedVersions(
    cache: RunCache,
    folder: string,
    found: FoundLockfile<LockfileName>,
): Map<string, string> {
    const parsers: Record<LockfileName, (path: string, text: string, importer: string) => Map<string, string>> = {
        'package-lock.json': parseNpmVersions,
        'npm-shrinkwrap.json': parseNpmVersions,
        'bun.lock': parseBunVersions,
        'pnpm-lock.yaml': parsePnpmVersions,
        'yarn.lock': (path, text) => {
            const manifest = posix.join(folder, PACKAGE_JSON);
            const manifestBytes = readOptionalBytes(cache, manifest, manifest);
            const content = manifestBytes === undefined ? undefined : decodeCachedText(cache, manifestBytes, manifest);
            const dependencies =
                content === undefined
                    ? {}
                    : listInstalledDependencies(parseJsonFile(manifest, content, dependencySectionsSchema));
            const specifiers = new Map(
                Object.entries(dependencies).flatMap((dependency) => parseSpecifier(dependency)),
            );
            return parseYarnVersions(path, text, specifiers);
        },
    };
    return parsers[found.lockfile](found.path, found.text, posix.relative(found.base, folder));
}

/**
Find the line where a lockfile declares a package, so a finding points at the entry to change. The name entry of a TOML
lockfile and the `node_modules` key of an npm lockfile come first, then a line with the name and the version, then the
first line with the name. A lockfile that does not write the name gives line 1.
*/
export function findLockedPackageLine(text: string, name: string, version: string): number {
    const escaped = name.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
    const named = new RegExp(String.raw`(?<![\w.-])(?<!@[\w.-]*/)${escaped}(?![\w./-])`, 'iu');
    const entry = new RegExp(String.raw`^\s*(?:name\s*=\s*"${escaped}"|"(?:.*/)?node_modules/${escaped}":)`, 'iu');
    const lines = text.split(LINE_BREAK);
    const found = [
        (line: string) => entry.test(line),
        (line: string) => named.test(line) && line.includes(version),
        (line: string) => named.test(line),
    ]
        .map((isMatch) => lines.findIndex((line) => isMatch(line)))
        .find((index) => index !== -1);
    return found === undefined ? 1 : found + 1;
}

export function listLockfileUrls(path: string, text: string): string[] {
    const parsed = parseLockfileDocument(path, text);
    const urls = posix.basename(path) === BUN_LOCKFILE ? listBunUrls(parsed) : [];
    const pending: unknown[] = [parsed];
    while (pending.length > 0) {
        const fields = listDownloadFields(pending.pop());
        urls.push(...fields.urls);
        pending.push(...fields.children.toReversed());
    }
    return urls;
}

export function readRootLockedVersion(cache: RunCache, tracked: readonly string[], name: string): string | undefined {
    const lockfiles = JAVASCRIPT_LOCKFILES.filter((path) => tracked.includes(path));
    const found = findNearestLockfile(cache, '', lockfiles);
    return found === undefined ? undefined : readLockedVersions(cache, '', found).get(name);
}
