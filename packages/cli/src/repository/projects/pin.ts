import semver from 'semver';
import { posix } from 'node:path';
import { realpathSync } from 'node:fs';
import type { Files } from '#cli/types/system.ts';
import { GspotError } from '#cli/system/errors.ts';
import { findValueAt } from '#cli/system/tables.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readGitPaths } from '#cli/repository/git/run.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { MISE_CONFIG_FILE } from '#cli/config/manifests.ts';
import { openJsonFile } from '#cli/parsers/formats/json.ts';
import { miseToolsSchema } from '#cli/schemas/repository.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { openTomlFile } from '#cli/parsers/formats/toml/edit.ts';
import { listMatchingPaths } from '#cli/system/files/folders.ts';
import type { MisePin, MiseFile } from '#cli/types/repository.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { readLockedVersions } from '#cli/parsers/projects/lockfiles.ts';
import { GIT_COMMITTED_PATHS_ARGUMENTS } from '#cli/config/repository/revisions.ts';
import { findBytes, decodeUtf8File, decodeCachedText } from '#cli/system/files/reads.ts';
import { selectStartRunner, buildInstallCommand } from '#cli/repository/projects/runner.ts';
import { MISE_FILES, MISE_CONFIG_GLOB, MISE_SHARED_FILES } from '#cli/config/repository/files.ts';
import { NODE_PROGRAM, OWNER_WRITABLE_FILE, GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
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
    const paths = listMiseFiles('', listMatchingPaths(root, [MISE_CONFIG_GLOB]), names);
    for (const path of paths) {
        const bytes = findBytes(root, path, path);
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
Pin this gspot in mise.toml, and pin Node.js when the root mise files name none, because mise otherwise starts gspot
with the Node.js of the system. A local mise file does not count, because the other clones lack it. Any Node.js entry
counts, a version list or a table included, so that the pin never replaces the Node.js that the user chose.
*/
export function writeMisePin(root: string): void {
    const writer = openFiles(root);
    const onDisk = writer.read(MISE_CONFIG_FILE);
    const text = onDisk === undefined ? '' : decodeUtf8File(MISE_CONFIG_FILE, onDisk.bytes);
    const document = openTomlFile(MISE_CONFIG_FILE, text);
    if (findMiseFilePin(readRootMiseFiles(root, MISE_SHARED_FILES), [NODE_PROGRAM]) === undefined)
        document.set(['tools', NODE_PROGRAM], SETUP_NODE_VERSION);
    document.set(['tools', GSPOT_MISE_TOOL], { version: cliPackage.version, ...GSPOT_MISE_OPTIONS });
    writer.write(MISE_CONFIG_FILE, {
        bytes: Buffer.from(document.getText()),
        mode: onDisk?.mode ?? OWNER_WRITABLE_FILE,
    });
}

export function readGspotPin(root: string): string | undefined {
    const manifest = readPackageJson(root, PACKAGE_JSON);
    const specifier = manifest === undefined ? undefined : listInstalledDependencies(manifest)[cliPackage.name];
    if (specifier === undefined)
        return findMiseFilePin(readRootMiseFiles(root, MISE_FILES), [GSPOT_MISE_TOOL])?.version;
    const locked = readLockedVersions(
        { root: realpathSync(root), sources: new Map(), texts: new WeakMap(), values: new Map() },
        '',
    )?.get(cliPackage.name);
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

/**
Pin this gspot in the devDependencies of the package.json that init found.
*/
export function writePackagePin(writer: Files): void {
    const manifest = writer.read(PACKAGE_JSON);
    if (manifest === undefined) throw new Error(`${PACKAGE_JSON} is missing.`);
    const document = openJsonFile(PACKAGE_JSON, decodeUtf8File(PACKAGE_JSON, manifest.bytes));
    document.set(['devDependencies', cliPackage.name], cliPackage.version);
    writer.write(PACKAGE_JSON, { ...manifest, bytes: Buffer.from(document.getText()) });
}
