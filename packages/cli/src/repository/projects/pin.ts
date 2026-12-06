import semver from 'semver';
import { posix } from 'node:path';
import { realpathSync } from 'node:fs';
import { GspotError } from '#cli/system/errors.ts';
import { findValueAt } from '#cli/system/tables.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readGitPaths } from '#cli/repository/git/run.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { MISE_CONFIG_FILE } from '#cli/config/manifests.ts';
import { miseToolsSchema } from '#cli/schemas/repository.ts';
import { listMatchingPaths } from '#cli/system/files/folders.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { NODE_PROGRAM, GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import type { MisePin, MiseFile, ManagedKeys } from '#cli/types/repository.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import { GIT_COMMITTED_PATHS_ARGUMENTS } from '#cli/config/repository/revisions.ts';
import { PACKAGE_JSON, JAVASCRIPT_LOCKFILES } from '#cli/config/parsers/projects.ts';
import { selectStartRunner, buildInstallCommand } from '#cli/repository/projects/runner.ts';
import { readLockedVersions, findNearestLockfile } from '#cli/parsers/projects/lockfiles.ts';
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

/**
List the mise files of a folder in the order that mise reads them: the names in their precedence order, then the conf.d
files among the paths, sorted. A conf.d file has no fixed name, so the caller passes the paths that hold it.
*/
export function listMiseFiles(
    folder: string,
    paths: Iterable<string>,
    names: readonly string[] = MISE_FILES,
): string[] {
    const escaped = folder.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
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
            { path: PACKAGE_JSON, keys: [{ key: ['devDependencies', cliPackage.name], value: cliPackage.version }] },
        ];
    if (pinPath !== MISE_CONFIG_FILE) return [];
    const isNodePinMissing = findMiseFilePin(readRootMiseFiles(root, MISE_SHARED_FILES), [NODE_PROGRAM]) === undefined;
    return [
        {
            path: MISE_CONFIG_FILE,
            keys: [
                ...(isNodePinMissing ? [{ key: ['tools', NODE_PROGRAM], value: SETUP_NODE_VERSION }] : []),
                { key: ['tools', GSPOT_MISE_TOOL], value: { version: cliPackage.version, ...GSPOT_MISE_OPTIONS } },
            ],
        },
    ];
}

export function readGspotPin(root: string): string | undefined {
    const manifest = readPackageJson(root, PACKAGE_JSON);
    const specifier = manifest === undefined ? undefined : listInstalledDependencies(manifest)[cliPackage.name];
    if (specifier === undefined)
        return findMiseFilePin(readRootMiseFiles(root, MISE_FILES), [GSPOT_MISE_TOOL])?.version;
    const cache = { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() };
    const found = findNearestLockfile(cache, '', JAVASCRIPT_LOCKFILES);
    const locked = found === undefined ? undefined : readLockedVersions(cache, '', found).get(cliPackage.name);
    return locked ?? semver.valid(specifier) ?? undefined;
}

/**
Find what makes the pin of the repository differ from this gspot. Two pins that differ come first, because the
install command of one pin leaves the other pin on its version. Only a pin that differs from this gspot reads the
tracked paths, because its install command names the package manager of a tracked lockfile.
*/
export async function findGspotPinMismatch(
    root: string,
    readTrackedPaths: () => string[] | Promise<string[]>,
): Promise<string | undefined> {
    const pin = readGspotPin(root);
    const misePin = findMiseFilePin(readRootMiseFiles(root, MISE_FILES), [GSPOT_MISE_TOOL]);
    if (pin !== undefined && misePin?.version !== undefined && pin !== misePin.version)
        return `${PACKAGE_JSON} pins gspot ${pin} and ${misePin.path} pins gspot ${misePin.version}. Keep one pin, set it to ${cliPackage.version}, then run gspot install.`;
    if (pin === undefined || pin === cliPackage.version) return undefined;
    const trackedPaths = await readTrackedPaths();
    const install = buildInstallCommand(selectStartRunner(root, trackedPaths).installCommand, cliPackage.name, pin);
    return `This repository pins gspot ${pin}; this is gspot ${cliPackage.version}. Run ${install}.`;
}

/**
Refuse a command of a repository whose pin differs from this gspot. This runs before the command reads the index, so it
reads the index itself.
*/
export async function assertGspotPin(root: string): Promise<void> {
    const mismatch = await findGspotPinMismatch(root, () => readGitPaths(root, GIT_COMMITTED_PATHS_ARGUMENTS, {}));
    if (mismatch !== undefined) throw new GspotError('arguments', mismatch);
}
