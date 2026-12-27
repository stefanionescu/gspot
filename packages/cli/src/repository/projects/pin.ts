import semver from 'semver';
import { posix } from 'node:path';
import { GspotError } from '#cli/system/errors.ts';
import { openRunCache } from '#cli/system/cache.ts';
import { findValueAt } from '#cli/system/tables.ts';
import { NODE_PROGRAM } from '#cli/config/system.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readGitPaths } from '#cli/repository/git/run.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { MISE_CONFIG_FILE } from '#cli/config/manifests.ts';
import { miseToolsSchema } from '#cli/schemas/repository.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { listMatchingPaths } from '#cli/system/files/folders.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { readRootLockedVersion } from '#cli/parsers/projects/lockfiles.ts';
import { buildPathMatcher, escapeGlobLiteral } from '#cli/system/patterns.ts';
import type { MisePin, MiseFile, ManagedKeys } from '#cli/types/repository.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import { GIT_COMMITTED_PATHS_ARGUMENTS } from '#cli/config/repository/revisions.ts';
import { selectStartRunner, buildInstallCommand } from '#cli/repository/projects/runner.ts';
import { MISE_FILES, MISE_CONFIG_GLOB, MISE_SHARED_FILES } from '#cli/config/repository/files.ts';
import { readPackageJson, listInstalledDependencies } from '#cli/parsers/projects/dependencies.ts';
import { GSPOT_MISE_TOOL, GSPOT_MISE_OPTIONS, SETUP_NODE_VERSION } from '#cli/config/repository/projects.ts';

/**
Get the version that an entry of a mise [tools] table pins: a version, the version of a table, or the first item of a
list, which is the version that mise runs.
*/
function getMiseToolVersion(entry: unknown): string | undefined {
    const first: unknown = Array.isArray(entry) ? entry[0] : entry;
    const version = typeof first === 'object' ? findValueAt(first, ['version']) : first;
    return typeof version === 'string' ? version : undefined;
}

function compareGspotPins(root: string, paths: string[], installed: string | null, misePin: MisePin | undefined) {
    const version = installed ?? misePin?.version;
    if (version === undefined) return { version };
    if (misePin?.version !== undefined && version !== misePin.version)
        return {
            version,
            mismatch: `${PACKAGE_JSON} pins gspot ${version} and ${misePin.path} pins gspot ${misePin.version}. Keep one pin, set it to ${cliPackage.version}, then run gspot install.`,
        };
    if (version === cliPackage.version) return { version };
    const install = buildInstallCommand(selectStartRunner(root, paths).installCommand, cliPackage.name, version);
    return {
        version,
        mismatch: `This repository pins gspot ${version}. This is gspot ${cliPackage.version}. Run ${install}.`,
    };
}

/**
List the mise files of a folder in the order that mise reads them: the names in their precedence order, then the conf.d
files among the paths, sorted. A conf.d file has no fixed name, so the caller passes the paths that hold it.
*/
export function listMiseFiles(
    folder: string,
    paths: Iterable<string>,
    names: readonly string[] = MISE_FILES,
): string[] {
    const escaped = escapeGlobLiteral(folder);
    const isConfigFile = buildPathMatcher([posix.join(escaped, MISE_CONFIG_GLOB)]);
    return [
        ...names.map((name) => posix.join(folder, name)),
        ...[...paths].filter((path) => isConfigFile(path)).toSorted(compareText),
    ];
}

export function* readRootMiseFiles(root: string, names: readonly string[]): Generator<MiseFile> {
    const paths = listMiseFiles('', listMatchingPaths(root, [MISE_CONFIG_GLOB], []), names);
    for (const path of paths) {
        const bytes = readOptionalBytes(root, path, path);
        const text = bytes === undefined ? undefined : decodeCachedText(root, bytes, path);
        if (text !== undefined) yield { path, tools: parseTomlFile(path, text, miseToolsSchema).tools };
    }
}

/**
Find the pin of a tool in the first mise file that names it, by any of its names, such as bun and npm:bun. mise merges
the [tools] tables of its files tool by tool, so the first file that names a tool sets it, whatever its entry holds.
*/
export function findMiseFilePin(files: Iterable<MiseFile>, names: readonly string[]): MisePin | undefined {
    for (const { path, tools } of files) {
        const name = names.find((each) => tools[each] !== undefined);
        if (name !== undefined) return { path, version: getMiseToolVersion(tools[name]) };
    }
    return undefined;
}

/**
List the keys that pin this gspot in the file that init chose: the devDependencies of package.json, or the tools of
mise.toml. The mise keys also pin Node.js when the root mise files name none, because mise otherwise starts gspot with
the Node.js of the system. A local mise file does not count, because the other clones lack it. Any Node.js entry
counts, a version list or a table included, so that the pin never replaces the Node.js that the user chose.
*/
export function buildPinKeys(root: string, pinPath: string | undefined): ManagedKeys[] {
    if (pinPath === PACKAGE_JSON)
        return [
            {
                path: PACKAGE_JSON,
                keys: [{ keyPath: ['devDependencies', cliPackage.name], value: cliPackage.version }],
            },
        ];
    if (pinPath !== MISE_CONFIG_FILE) return [];
    const isNodePinMissing = findMiseFilePin(readRootMiseFiles(root, MISE_SHARED_FILES), [NODE_PROGRAM]) === undefined;
    return [
        {
            path: MISE_CONFIG_FILE,
            keys: [
                ...(isNodePinMissing ? [{ keyPath: ['tools', NODE_PROGRAM], value: SETUP_NODE_VERSION }] : []),
                { keyPath: ['tools', GSPOT_MISE_TOOL], value: { version: cliPackage.version, ...GSPOT_MISE_OPTIONS } },
            ],
        },
    ];
}

/**
Use the same Git inventory for the locked version and the command that repairs a mismatch.
*/
export async function readGspotPin(
    root: string,
    tracked?: string[],
): Promise<{ version: string | undefined; mismatch?: string }> {
    const cache = openRunCache(root);
    const manifest = readPackageJson(cache, PACKAGE_JSON);
    const specifier = manifest === undefined ? undefined : listInstalledDependencies(manifest)[cliPackage.name];
    const misePin = findMiseFilePin(readRootMiseFiles(root, MISE_FILES), [GSPOT_MISE_TOOL]);
    if (specifier === undefined && misePin?.version === undefined) return { version: undefined };
    const paths = tracked ?? (await readGitPaths(root, GIT_COMMITTED_PATHS_ARGUMENTS, {}));
    const locked = specifier === undefined ? undefined : readRootLockedVersion(cache, paths, cliPackage.name);
    const installed = locked ?? semver.valid(specifier);
    return compareGspotPins(root, paths, installed, misePin);
}

export async function assertGspotPin(root: string, tracked?: string[]): Promise<string | undefined> {
    const { version, mismatch } = await readGspotPin(root, tracked);
    if (mismatch !== undefined) throw new GspotError('arguments', mismatch);
    return version;
}
