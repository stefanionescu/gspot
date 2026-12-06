import { join, dirname } from 'node:path';
import { patch } from '@decimalturn/toml-patch';
import { remember } from '#cli/system/cache.ts';
import { getRequired } from '#cli/system/maps.ts';
import { GspotError } from '#cli/system/errors.ts';
import { findValueAt } from '#cli/system/tables.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import type { SpawnResult } from '#cli/types/system.ts';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { miseLockfileSchema } from '#cli/schemas/parsers.ts';
import { findMissingBuild } from '#cli/tools/host-builds.ts';
import { NETWORK_ADVICE } from '#cli/config/tools/installers.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { listProgramPaths } from '#cli/system/processes/programs.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { redactInstallOutput } from '#cli/tools/installers/credentials.ts';
import { writePlans, planReplacements } from '#cli/repository/files/writes.ts';
import { findMisePin, listMisePins, listPackagePins } from '#cli/tools/pins.ts';
import { GSPOT_PATHS, MISE_LOCKFILE, MISE_CONFIG_FILE } from '#cli/config/manifests.ts';
import { runInstallStep, runRequiredInstallStep } from '#cli/tools/installers/steps.ts';
import { MISE_PRESENCE, buildMiseTrust, readMiseBinList } from '#cli/tools/programs/mise.ts';
import type { MiseInstall, MiseToolPin, ToolInstall, GeneratedFile } from '#cli/types/tools.ts';
import { UV_PROGRAM, GSPOT_FOLDER, MISE_PROGRAM, OPERATING_SYSTEMS, OWNER_WRITABLE_FILE } from '#cli/config/system.ts';

import {
    MISE_TOOL_NOUN,
    MISE_FORCE_FLAG,
    GITHUB_RATE_LIMIT,
    MISE_RELEASE_HOSTS,
    MISE_LOCK_ARGUMENTS,
    GITHUB_TOKEN_MESSAGE,
    MISE_PLATFORM_PREFIX,
    MISE_CHECKSUM_PATTERN,
    MISE_LOCK_ENVIRONMENT,
    MISE_RELEASE_PROTOCOL,
    MISE_CHECKSUM_MISMATCH,
    MISE_INSTALL_ARGUMENTS,
    MISE_LOCKED_ENVIRONMENT,
    MISE_BIN_PATHS_ARGUMENTS,
    CHECKSUM_MISMATCH_MESSAGE,
    MISE_CEILING_PATHS_VARIABLE,
    MISE_TRUSTED_PATHS_VARIABLE,
} from '#cli/config/tools/mise.ts';

function selectMiseTools(install: ToolInstall) {
    const { session, tools, checkTools } = install;
    const configurations = session.toolConfigurations;
    const host = {
        platform:
            OPERATING_SYSTEMS.find((platform) => platform.nodeName === process.platform)?.name ?? process.platform,
        arch: process.arch,
    };
    const hookTools = tools.filter(
        (tool) =>
            checkTools.has(tool.name) && findMissingBuild(tool, host) === undefined && findMisePin(tool) !== undefined,
    );
    const toolNamesByPin = new Map(hookTools.map((tool) => [findMisePin(tool)?.name, tool.name]));
    const pins = listMisePins(configurations).filter(
        (pin) =>
            toolNamesByPin.has(pin.name) ||
            (pin.name === UV_PROGRAM && listPackagePins(configurations).python.length > 0),
    );
    return { pins, hookTools, toolNamesByPin };
}

/**
Pick the advice that follows the output of a failed mise install. The shown output keeps only its end, which can leave
out the lines of a mismatch, so the advice repeats the lines that name the address and both checksums. Those lines pass
through the same redaction as the shown output, so the advice prints no credentials that the address carries.
*/
function selectInstallAdvice(result: Pick<SpawnResult, 'stdout' | 'stderr'>, rerun: string): string {
    if (GITHUB_RATE_LIMIT.test(`${result.stdout}\n${result.stderr}`))
        return GITHUB_TOKEN_MESSAGE.replace('<command>', () => rerun);
    const mismatch = MISE_CHECKSUM_MISMATCH.exec(`${result.stdout}\n${result.stderr}`)?.[0];
    if (mismatch === undefined) return NETWORK_ADVICE;
    const lines = redactInstallOutput({ stdout: mismatch, stderr: '' }, []);
    return `${lines}\n${CHECKSUM_MISMATCH_MESSAGE.replace('<command>', () => rerun)}`;
}

function getMiseProject(install: ToolInstall): GeneratedFile {
    const project = install.generated.files.find(({ path }) => path === GSPOT_PATHS.miseProject);
    if (project === undefined) throw new Error(`The tool projects hold no ${GSPOT_PATHS.miseProject}.`);
    return project;
}

async function runMiseInstall(install: ToolInstall, command: string[]): Promise<void> {
    const { root } = install.session;
    const trust = buildMiseTrust(root, getMiseProject(install).content, install.rerun);
    if ('refusal' in trust) throw new GspotError('install', trust.refusal);
    await runRequiredInstallStep(install, command, {
        cwd: join(root, GSPOT_FOLDER),
        env: { ...MISE_LOCKED_ENVIRONMENT, ...trust.variables },
        step: `installing mise tools from ${GSPOT_PATHS.miseProject}`,
        name: `The command ${command.join(' ')}`,
        selectAdvice: (result) => selectInstallAdvice(result, install.rerun),
    });
}

function isReleaseAddress(address: unknown): boolean {
    if (typeof address !== 'string') return false;
    const url = URL.parse(address);
    return url?.protocol === MISE_RELEASE_PROTOCOL && MISE_RELEASE_HOSTS.has(url.hostname);
}

function isLockedRelease(pin: MiseToolPin, locked: object): boolean {
    const entries: Array<[string, unknown]> = Object.entries(locked);
    const platforms = entries.filter(([name]) => name.startsWith(MISE_PLATFORM_PREFIX));
    if (platforms.length === 0) return false;
    return platforms.every(([name, value]) => {
        const audited = pin.checksums[name.slice(MISE_PLATFORM_PREFIX.length)];
        const urlApi = findValueAt(value, ['url_api']);
        return (
            audited !== undefined &&
            audited === findValueAt(value, ['checksum']) &&
            isReleaseAddress(findValueAt(value, ['url'])) &&
            (urlApi === undefined || isReleaseAddress(urlApi))
        );
    });
}

function buildChecksummedLockfile(lockfile: string, pins: MiseToolPin[], rerun: string): string {
    const document = tryParseFile(() => parseTomlFile(GSPOT_PATHS.miseLockfile, lockfile, miseLockfileSchema));
    if (document === undefined)
        throw new GspotError('install', `mise lock produced no tool records. Run ${rerun} again.`);
    for (const pin of pins) {
        const versions = document.tools[pin.name] ?? [];
        for (const version of versions) if (version.version === pin.version) fillVersionChecksums(version, pin);
    }
    return patch(lockfile, document);
}

/**
Run mise lock in a scratch folder, and fail with its output when it fails.

@returns the redacted output, and the advice for a GitHub rate limit, for a later failure to name.
*/
async function runMiseLock(install: ToolInstall, folder: string): Promise<{ output: string; tokenAdvice: string }> {
    const result = await runInstallStep(install, MISE_LOCK_ARGUMENTS, {
        step: `locking the mise tools in ${GSPOT_PATHS.miseLockfile}`,
        cwd: folder,
        env: {
            ...MISE_LOCK_ENVIRONMENT,
            [MISE_TRUSTED_PATHS_VARIABLE]: folder,
            [MISE_CEILING_PATHS_VARIABLE]: dirname(folder),
        },
    });
    const output = redactInstallOutput(result, []);
    const tokenAdvice = GITHUB_RATE_LIMIT.test(`${result.stdout}\n${result.stderr}`)
        ? `\n${GITHUB_TOKEN_MESSAGE.replace('<command>', () => install.rerun)}`
        : '';
    if (result.code !== 0) {
        const exitStatus = result.signal === undefined ? `exit ${String(result.code)}` : `stopped by ${result.signal}`;
        throw new GspotError(
            'install',
            `The command ${MISE_LOCK_ARGUMENTS.join(' ')} failed (${exitStatus}):\n${output}${tokenAdvice}`,
        );
    }
    return { output, tokenAdvice };
}

async function writeMiseLockfile(install: ToolInstall, project: GeneratedFile): Promise<void> {
    const pins = listMisePins(install.session.toolConfigurations);
    const saved = install.writer.read(GSPOT_PATHS.miseLockfile);
    const savedText = saved?.bytes.toString('utf8');
    if (isMiseLockfileFresh(pins, savedText)) return;
    using scratch = createTemporaryFolder();
    writeFileSync(join(scratch.path, MISE_CONFIG_FILE), project.content);
    if (
        savedText !== undefined &&
        tryParseFile(() => parseTomlFile(GSPOT_PATHS.miseLockfile, savedText, miseLockfileSchema)) !== undefined
    )
        writeFileSync(join(scratch.path, MISE_LOCKFILE), savedText);
    const { output, tokenAdvice } = await runMiseLock(install, scratch.path);
    const content = buildChecksummedLockfile(
        readFileSync(join(scratch.path, MISE_LOCKFILE), 'utf8'),
        pins,
        install.rerun,
    );
    const missing = pins.filter((pin) => !isMiseLockfileFresh([pin], content));
    const names = missing.map((pin) => `${pin.name} ${pin.version}`).join(', ');
    if (missing.length > 0)
        throw new GspotError('install', `mise lock did not lock ${names}.\n${output}${tokenAdvice}`);
    writePlans(
        install.writer,
        planReplacements(install.writer, [
            {
                path: GSPOT_PATHS.miseLockfile,
                next: { bytes: Buffer.from(content), mode: OWNER_WRITABLE_FILE },
                previous: saved,
            },
        ]),
    );
}

function fillPlatformChecksum(platform: object, system: string, pin: MiseToolPin): void {
    const written = findValueAt(platform, ['checksum']);
    if (typeof written === 'string' && MISE_CHECKSUM_PATTERN.test(written)) return;
    const checksum = pin.checksums[system];
    if (checksum === undefined)
        throw new Error(`The pin of ${pin.name} has no audited checksum for ${system}, which mise lock locked.`);
    Reflect.set(platform, 'checksum', checksum);
}

function fillVersionChecksums(version: Record<string, unknown>, pin: MiseToolPin): void {
    for (const [name, platform] of Object.entries(version))
        if (
            name.startsWith(MISE_PLATFORM_PREFIX) &&
            typeof platform === 'object' &&
            platform !== null &&
            !Array.isArray(platform) &&
            !(platform instanceof Date)
        )
            fillPlatformChecksum(platform, name.slice(MISE_PLATFORM_PREFIX.length), pin);
}

/**
Compare the mise pins with the versions recorded in the mise lockfile. Each locked download must come from a release
host over HTTPS, and each locked checksum must equal the audited checksum of the pin on that platform.
*/
export function isMiseLockfileFresh(pins: MiseToolPin[], lockfile: string | undefined): boolean {
    if (pins.length === 0) return true;
    const parsed =
        lockfile === undefined
            ? undefined
            : tryParseFile(() => parseTomlFile(GSPOT_PATHS.miseLockfile, lockfile, miseLockfileSchema));
    if (parsed === undefined) return false;
    return pins.every(
        (pin) =>
            parsed.tools[pin.name]?.some((locked) => locked.version === pin.version && isLockedRelease(pin, locked)) ===
            true,
    );
}

export async function installMiseTools(install: ToolInstall): Promise<MiseInstall> {
    const { session, steps } = install;
    const { pins, hookTools, toolNamesByPin } = selectMiseTools(install);
    if (
        !remember(session.toolCache, MISE_PRESENCE, MISE_PROGRAM, () => listProgramPaths(MISE_PROGRAM)[0] !== undefined)
    ) {
        const missing = pins.flatMap((pin) => {
            const name = pin.name === UV_PROGRAM ? UV_PROGRAM : getRequired(toolNamesByPin, pin.name, MISE_TOOL_NOUN);
            return listProgramPaths(name)[0] === undefined ? [`${name} ${pin.version}`] : [];
        });
        const note = missing.length === 0 ? '' : `Install mise, or install these tools yourself: ${missing.join(', ')}`;
        return { installed: '', note, binPaths: [], tools: [] };
    }
    const project = getMiseProject(install);
    await writeMiseLockfile(install, project);
    const names = pins.map((pin) => pin.name);
    if (names.length > 0) {
        await runMiseInstall(install, [...MISE_INSTALL_ARGUMENTS, ...names]);
        steps.push([...MISE_BIN_PATHS_ARGUMENTS, ...names]);
    }
    // With no selected pin to install, the lookups still read the bin paths of every mise pin of the session.
    const { folders, failure = '' } = await readMiseBinList(
        session.root,
        names.length > 0 ? names : [...new Set(listMisePins(session.toolConfigurations).map((pin) => pin.name))],
        { timeoutSeconds: session.settings.tool_timeout_seconds, project: project.content, rerun: install.rerun },
    );
    if (names.length === 0) return { installed: '', note: failure, binPaths: folders, tools: [] };
    const toolCount = `${String(names.length)} ${MISE_TOOL_NOUN}${names.length === 1 ? '' : 's'}`;
    return {
        installed: `installed ${toolCount} with mise`,
        note: failure,
        binPaths: folders,
        tools: hookTools,
    };
}

export async function reinstallMiseTools(install: ToolInstall, pins: MiseToolPin[]): Promise<void> {
    if (pins.length === 0) return;
    const versions = pins.map((pin) => `${pin.name}@${pin.version}`);
    await runMiseInstall(install, [...MISE_INSTALL_ARGUMENTS, MISE_FORCE_FLAG, ...versions]);
}
