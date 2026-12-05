import semver from 'semver';
import { isTable } from '#cli/system/tables.ts';
import type { Files } from '#cli/types/system.ts';
import { GspotError } from '#cli/system/errors.ts';
import { createRunCache } from '#cli/system/cache.ts';
import { readGitPaths } from '#cli/repository/git/run.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { MISE_CONFIG_FILE } from '#cli/config/manifests.ts';
import { openJsonFile } from '#cli/parsers/formats/json.ts';
import { MISE_FILES } from '#cli/config/repository/files.ts';
import { miseToolsSchema } from '#cli/schemas/repository.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { openTomlFile } from '#cli/parsers/formats/toml/edit.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { findText, decodeUtf8File } from '#cli/system/files/reads.ts';
import { readLockedVersions } from '#cli/parsers/projects/lockfiles.ts';
import { NODE_PROGRAM, OWNER_WRITABLE_FILE } from '#cli/config/system.ts';
import { GIT_COMMITTED_PATHS_ARGUMENTS } from '#cli/config/repository/revisions.ts';
import { GSPOT_MISE_TOOL, GSPOT_MISE_OPTIONS, SETUP_NODE_VERSION } from '#cli/config/repository/projects.ts';
import { readCliSpecifier, selectStartRunner, buildInstallCommand } from '#cli/repository/projects/runner.ts';

/**
Read the tools of the first mise file that the root holds, in the order of MISE_FILES.
*/
export function readMiseTools(root: string): Record<string, unknown> {
    for (const file of MISE_FILES) {
        const text = findText(root, file);
        if (text !== undefined) return parseTomlFile(file, text, miseToolsSchema).tools;
    }
    return {};
}

/**
Any Node.js entry counts, a version list or a table included, so that the pin never replaces the Node.js that the user
chose.
*/
export function hasNodePin(tools: Record<string, unknown>): boolean {
    return tools[NODE_PROGRAM] !== undefined;
}

/**
Get the version that an entry of a mise [tools] table pins: a version, the version of a table, or the first item of a
list, which is the version that mise runs.
*/
export function getMiseToolVersion(entry: unknown): string | undefined {
    const first: unknown = Array.isArray(entry) ? entry[0] : entry;
    const version = isTable(first) ? first['version'] : first;
    return typeof version === 'string' ? version : undefined;
}

export function readMisePin(root: string, tool: string): string | undefined {
    return getMiseToolVersion(readMiseTools(root)[tool]);
}

/**
Pin this gspot in mise.toml, and pin Node.js when mise.toml names none, because mise otherwise starts gspot with the
Node.js of the system.
*/
export function writeMisePin(writer: Files): void {
    const onDisk = writer.read(MISE_CONFIG_FILE);
    const text = onDisk === undefined ? '' : decodeUtf8File(MISE_CONFIG_FILE, onDisk.bytes);
    const document = openTomlFile(MISE_CONFIG_FILE, text);
    const tools = document.getValue(['tools']);
    if (!isTable(tools) || !hasNodePin(tools)) document.set(['tools', NODE_PROGRAM], SETUP_NODE_VERSION);
    document.set(['tools', GSPOT_MISE_TOOL], { version: cliPackage.version, ...GSPOT_MISE_OPTIONS });
    writer.write(MISE_CONFIG_FILE, {
        bytes: Buffer.from(document.getText()),
        mode: onDisk?.mode ?? OWNER_WRITABLE_FILE,
    });
}

export function readGspotPin(root: string): string | undefined {
    const specifier = readCliSpecifier(root);
    if (specifier === undefined) return readMisePin(root, GSPOT_MISE_TOOL);
    const locked = readLockedVersions(createRunCache(root), '')?.get(cliPackage.name);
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
    const misePin = readMisePin(root, GSPOT_MISE_TOOL);
    if (pin !== undefined && misePin !== undefined && pin !== misePin)
        return `${PACKAGE_JSON} pins gspot ${pin} and ${MISE_CONFIG_FILE} pins gspot ${misePin}. Keep one pin, set it to ${cliPackage.version}, then run gspot install.`;
    if (pin === undefined || pin === cliPackage.version) return undefined;
    const install = buildInstallCommand(
        selectStartRunner(root, await readTrackedPaths()).installCommand,
        cliPackage.name,
        pin,
    );
    return `This repository pins gspot ${pin}; this is gspot ${cliPackage.version}. Run ${install}.`;
}

/**
Refuse a command of a repository whose pin differs from this gspot. This runs before the command reads the index, so it
reads the index itself, and only for a pin that differs.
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
