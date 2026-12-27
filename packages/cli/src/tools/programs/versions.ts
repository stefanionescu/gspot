import semver from 'semver';
import { realpathSync } from 'node:fs';
import { runTool } from '#cli/tools/run.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { stripVTControlCharacters } from 'node:util';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import type { PackageJson } from '#cli/types/parsers.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { formatOutputTail } from '#cli/system/processes/run.ts';
import { isInFolder, findLocalPath } from '#cli/system/paths.ts';
import { sep, join, dirname, basename, relative } from 'node:path';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { readToolProjectPackage } from '#cli/tools/programs/packages.ts';
import { PACKAGE_JSON, PYTHON_NAME_SEPARATORS } from '#cli/config/parsers/projects.ts';
import type { InspectedTool, ToolInspection, ParsedToolVersion } from '#cli/types/tools.ts';

import {
    NO_VERSION,
    VERSION_FLAG,
    NPM_BIN_FOLDER,
    DISTRIBUTION_SUFFIX,
    PYTHON_LIBRARY_FOLDERS,
    PYTHON_PACKAGES_FOLDER,
} from '#cli/config/tools/programs.ts';

function findVersionAbove(
    root: string,
    start: string,
    name: string,
    read: (root: string, path: string) => PackageJson | undefined,
): string | undefined {
    for (let folder = start; folder !== dirname(folder); folder = dirname(folder)) {
        const parsed = read(root, join(folder, PACKAGE_JSON));
        if (parsed?.name === name) return parsed.version;
    }
    return undefined;
}

function readPackageVersion(root: string, path: string, name: string | undefined): string | undefined {
    if (name === undefined) return undefined;
    const nativePath = relative(root, path);
    const relativePath = sep === '/' ? nativePath : nativePath.split(sep).join('/');
    const isToolProject = isInFolder(relativePath, GSPOT_FOLDER);
    const folder = dirname(isToolProject ? openFileSystem(root).readCanonicalPath(relativePath) : realpathSync(path));
    const start = basename(folder) === basename(NPM_BIN_FOLDER) ? join(dirname(folder), name) : folder;
    // A tool outside the tool project can sit outside the repository, as a global install does, so each read stays in
    // the folder of its package.json. An error names the file by its path from the repository root, or by its absolute
    // path outside the repository.
    return findVersionAbove(
        root,
        start,
        name,
        isToolProject
            ? readToolProjectPackage
            : (from, path) => readPackageJson(dirname(path), basename(path), findLocalPath(from, path) ?? path),
    );
}

function parseVersion(text: string, tool: Tool): string | undefined {
    if (tool.version_pattern === undefined) return semver.coerce(text)?.version;
    const match = new RegExp(tool.version_pattern, 'u').exec(text);
    return match?.[1] ?? match?.[0];
}

function findVersionFailure(
    result: SpawnResult,
    tool: Tool,
    text: string,
    version: string | undefined,
): ParsedToolVersion | undefined {
    const failure = findRunFailure(result, tool, text);
    if (failure !== undefined) return failure;
    return version === undefined && tool.kind === 'package'
        ? { state: 'missing', note: `The version command of the host tool does not list ${tool.name}.` }
        : undefined;
}

function findRunFailure(result: SpawnResult, tool: Tool, text: string): ParsedToolVersion | undefined {
    if (result.end === 'timed-out') return { state: 'error', note: `Reading the version of ${tool.name} timed out.` };
    if (result.end === 'missing')
        return { state: 'missing', note: text === '' ? `${tool.name} is not installed.` : text };
    if (text.includes(NO_VERSION)) return { state: 'missing', note: 'not installed' };
    if (result.code === 0) return undefined;
    const exitStatus = result.signal === undefined ? `exit ${String(result.code)}` : `stopped by ${result.signal}`;
    const failure = `The version command of ${tool.name} failed (${exitStatus})`;
    const detail = formatOutputTail(result, '');
    return { state: 'error', note: detail === '' ? `${failure}.` : `${failure}: ${detail}` };
}

function isBelowMinimum(found: string | undefined, minimum: string | undefined): boolean {
    const version = semver.coerce(found);
    const lowest = semver.coerce(minimum);
    return version !== null && lowest !== null && semver.lt(version, lowest);
}

function parseVersionOutput(tool: Tool, result: SpawnResult, metadataVersion: string | undefined): ParsedToolVersion {
    const text = stripVTControlCharacters(`${result.stdout}\n${result.stderr}`).trim();
    const version = metadataVersion ?? parseVersion(text, tool);
    const failure = findVersionFailure(result, tool, text, version);
    if (failure !== undefined) return failure;
    return version === undefined || semver.coerce(version) === null
        ? { state: 'error', note: `${tool.name} did not report a valid version: ${text}` }
        : { version };
}

function readDistributionVersion(root: string, tool: Tool): string | undefined {
    const name = tool.installers.pypi?.name;
    if (name === undefined) return undefined;
    const fileSystem = openFileSystem(root);
    const prefix = `${name.toLowerCase().replaceAll(PYTHON_NAME_SEPARATORS, '-')}-`;
    const folders = PYTHON_LIBRARY_FOLDERS.flatMap((library) => {
        const path = `${GSPOT_PATHS.pythonEnvironment}/${library}`;
        return [path, ...fileSystem.list(path).map((name) => `${path}/${name}`)];
    }).map((path) => `${path}/${PYTHON_PACKAGES_FOLDER}`);
    for (const folder of folders) {
        const found = fileSystem.list(folder).find((folderName) => {
            return (
                folderName.endsWith(DISTRIBUTION_SUFFIX) &&
                folderName.toLowerCase().replaceAll(PYTHON_NAME_SEPARATORS, '-').startsWith(prefix)
            );
        });
        if (found !== undefined) return found.slice(prefix.length, -DISTRIBUTION_SUFFIX.length);
    }
    return undefined;
}

function runVersionCommand(inspected: InspectedTool, path: string): Promise<SpawnResult> {
    const { root, cwd, tool, timeoutSeconds } = inspected;
    const nativePath = relative(root, path);
    const localPath = sep === '/' ? nativePath : nativePath.split(sep).join('/');
    const isToolProgram = isInFolder(localPath, GSPOT_FOLDER);
    return runTool([path, ...(tool.version_command ?? [VERSION_FLAG])], {
        cwd: isToolProgram ? join(root, GSPOT_FOLDER) : cwd,
        timeoutSeconds,
        cancelSignal: inspected.cancelSignal,
    });
}

function readMetadataVersion(inspected: InspectedTool, path: string): string | undefined {
    const { root, tool, miseBinPaths } = inspected;
    const npm = tool.installers['npm'];
    const installed = readPackageVersion(root, path, npm?.name);
    if (installed !== undefined && npm?.version === tool.version) return installed;
    if (tool.system === true) return undefined;
    return miseBinPaths?.includes(dirname(path)) === true ? tool.version : readDistributionVersion(root, tool);
}

export function detectVersionState(
    found: string,
    want: string | undefined,
    minimum: string | undefined,
): ToolInspection['state'] {
    if (want === undefined) return isBelowMinimum(found, minimum) ? 'outdated' : 'system';
    const version = semver.coerce(found);
    if (version === null) return 'error';
    if (isBelowMinimum(found, minimum)) return 'outdated';
    const pinVersion = semver.coerce(want);
    return pinVersion !== null && semver.gt(version, pinVersion) ? 'newer' : 'ok';
}

/**
Read the version of a tool. A package.json or a Python dist-info folder gives it for a tool that gspot installs. The
pin gives it for a program in a mise folder of that pin. Every other tool runs its version command.

With runsVersionCommand, every program runs it. A package keeps its package version, because some npm tools print
another one. A program in a mise folder reports what it prints, because the pin does not prove what the folder holds.
*/
export async function readToolVersion(inspected: InspectedTool, path: string): Promise<ParsedToolVersion> {
    const { tool, miseBinPaths, runsVersionCommand } = inspected;
    const metadataVersion = readMetadataVersion(inspected, path);
    if (metadataVersion !== undefined && runsVersionCommand !== true) return { version: metadataVersion };
    const result = await runVersionCommand(inspected, path);
    inspected.cancelSignal?.throwIfAborted();
    return parseVersionOutput(
        tool,
        result,
        miseBinPaths?.includes(dirname(path)) === true ? undefined : metadataVersion,
    );
}
