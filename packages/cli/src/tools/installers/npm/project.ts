import { join } from 'node:path';
import { GspotError } from '#cli/system/errors.ts';
import { readFileSync, writeFileSync } from 'node:fs';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { listNpmProjectPins } from '#cli/tools/pins.ts';
import { formatExit } from '#cli/system/processes/run.ts';
import { formatCount } from '#cli/system/text/messages.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { findProgram } from '#cli/system/processes/programs.ts';
import type { ReplacementRequest } from '#cli/types/repository.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { parseToolLockfile } from '#cli/parsers/projects/tool-lockfiles.ts';
import { runInstallStep, formatRerunMessage } from '#cli/tools/installers/steps.ts';
import { GSPOT_FOLDER, NODE_PROGRAM, OWNER_WRITABLE_FILE } from '#cli/config/system.ts';
import { buildPackageManagerCommand } from '#cli/repository/projects/package-manager.ts';
import { writeNpmrc, listRegistryCredentials } from '#cli/tools/installers/npm/registry.ts';
import { listNpmReleases, readReleaseAgeHold } from '#cli/tools/installers/network/releases.ts';
import { writeBunReleaseAge, buildReleaseAgeCommand } from '#cli/tools/installers/npm/release-age.ts';
import { redactInstallOutput, assertCredentialFreeLockfile } from '#cli/tools/installers/credentials.ts';

import type {
    ToolInstall,
    GeneratedFile,
    NpmToolInstall,
    PackageManagerRun,
    PackageManagerRequest,
} from '#cli/types/tools.ts';
import {
    hasLockedNpmPins,
    buildLockfilePath,
    selectLockfileName,
    stripBunRegistryUrls,
    hasStandardNpmOrigins,
} from '#cli/tools/installers/npm/lockfiles.ts';
import {
    CI_NODE,
    NPMRC_FILE,
    NPM_TOOL_NOUN,
    INSTALL_FAILURE,
    LOCKFILE_FAILURE,
    NPM_SETTING_PREFIX,
    NODE_MISSING_MESSAGE,
    DELETED_LOCKFILE_MESSAGE,
    NPM_USER_CONFIG_VARIABLE,
    PACKAGE_MANAGER_ARGUMENTS,
    NPM_CONFIG_FOLDER_VARIABLE,
    LOCKFILE_CREDENTIAL_MESSAGE,
    PACKAGE_MANAGER_SETTINGS_NAME,
    NPM_LOCKFILE_CREDENTIAL_MESSAGE,
} from '#cli/config/tools/installers.ts';

async function createNpmLockfile(install: NpmToolInstall, toolProjectFile: GeneratedFile): Promise<string> {
    if (findProgram(NODE_PROGRAM) === undefined) throw new GspotError('install', NODE_MISSING_MESSAGE);
    const packageManager = install.toolPackageManager;
    using scratch = createTemporaryFolder();
    const runFolder = scratch.path;
    writeFileSync(join(runFolder, PACKAGE_JSON), toolProjectFile.content);
    const lockfileArguments = PACKAGE_MANAGER_ARGUMENTS[packageManager.name].lockfile;
    const run = await runPackageManager(install, {
        runFolder,
        commandArguments: buildReleaseAgeCommand(lockfileArguments, packageManager, install.releaseAgeDays),
        failure: LOCKFILE_FAILURE,
    });
    const content = readFileSync(join(runFolder, selectLockfileName(packageManager.name)), 'utf8');
    assertCredentialFreeLockfile(content, run.credentials, LOCKFILE_CREDENTIAL_MESSAGE);
    return packageManager.name === 'bun' ? stripBunRegistryUrls(content, run.environment) : content;
}

async function runPackageManager(install: NpmToolInstall, request: PackageManagerRequest): Promise<PackageManagerRun> {
    const { runFolder, commandArguments, failure } = request;
    const { toolPackageManager, registryEnvironment } = install;
    const credentials = listRegistryCredentials(registryEnvironment);
    using settings = createTemporaryFolder();
    const env = {
        ...registryEnvironment,
        ...writeNpmrc(settings.path, registryEnvironment),
        [`${NPM_SETTING_PREFIX}userconfig`]: join(settings.path, NPMRC_FILE),
        [NPM_USER_CONFIG_VARIABLE]: join(settings.path, NPMRC_FILE),
        [NPM_CONFIG_FOLDER_VARIABLE]: settings.path,
    };
    const args =
        toolPackageManager.name === 'bun'
            ? [...commandArguments, `--config=${writeBunReleaseAge(settings.path, install.releaseAgeDays)}`]
            : commandArguments;
    const command = buildPackageManagerCommand(toolPackageManager.command, args, CI_NODE);
    const result = await runInstallStep(install, command, {
        cwd: runFolder,
        env,
        step: `installing npm tools with ${toolPackageManager.name} in ${GSPOT_PATHS.nodeModules}`,
    });
    if (result.code !== 0) {
        const output = redactInstallOutput(result, credentials);
        const releases = listNpmReleases(listNpmProjectPins(install.session), env);
        const explanation = await readReleaseAgeHold(install, output, releases);
        throw new GspotError(
            'install',
            `${explanation}${toolPackageManager.name} ${failure} (${formatExit(result)}).\n${output}`,
        );
    }
    return { environment: env, credentials };
}

function formatInstalledTools({ session, toolPackageManager }: NpmToolInstall): string {
    const count = Object.keys(listNpmProjectPins(session)).length;
    return `installed ${formatCount(count, NPM_TOOL_NOUN)} in ${GSPOT_PATHS.nodeModules} (${toolPackageManager.name} ${toolPackageManager.version})`;
}

function assertSettingsFree(install: ToolInstall): void {
    const paths = install.writer
        .list(GSPOT_FOLDER)
        .filter((name) => PACKAGE_MANAGER_SETTINGS_NAME.test(name))
        .map((name) => `${GSPOT_FOLDER}/${name}`);
    if (paths.length > 0)
        throw new GspotError(
            'install',
            `gspot runs the package manager in ${GSPOT_FOLDER} only when no package manager settings file sits there. Delete ${paths.join(', ')}, then run ${install.rerun}.`,
        );
}

export async function planNpmLockfile(
    install: NpmToolInstall,
    toolProjectFile: GeneratedFile,
): Promise<ReplacementRequest> {
    const path = buildLockfilePath(install.toolPackageManager.name);
    const previous = install.writer.read(path);
    if (previous !== undefined && isNpmLockfileFresh(install))
        return { path, next: { bytes: previous.bytes, mode: OWNER_WRITABLE_FILE }, previous };
    const content = await createNpmLockfile(install, toolProjectFile);
    return { path, next: { bytes: Buffer.from(content), mode: OWNER_WRITABLE_FILE }, previous };
}

export function isNpmLockfileFresh(install: NpmToolInstall): boolean {
    const { toolPackageManager, registryEnvironment } = install;
    const lockfile = selectLockfileName(toolPackageManager.name);
    const saved = install.writer.read(buildLockfilePath(toolPackageManager.name));
    if (saved === undefined) return false;
    const text = saved.bytes.toString('utf8');
    const credentials = listRegistryCredentials(registryEnvironment);
    assertCredentialFreeLockfile(text, credentials, NPM_LOCKFILE_CREDENTIAL_MESSAGE);
    const dependencies = listNpmProjectPins(install.session);
    const document = parseToolLockfile(lockfile, text, toolPackageManager.name);
    return (
        document !== undefined &&
        hasLockedNpmPins(toolPackageManager.name, document, dependencies) &&
        hasStandardNpmOrigins(toolPackageManager.name, document, registryEnvironment)
    );
}

/**
Resolve and install the npm tool project in one npm run in .gspot, when its lockfile is missing or stale. The run
starts with no lockfile and no node_modules folder, so npm resolves the tree as a lock run in an empty folder does, and
writes the lockfile that later installs read. A lockfile that holds credentials is deleted, and the error stays.
*/
export async function installUnlockedNpmTools(install: NpmToolInstall): Promise<string> {
    if (findProgram(NODE_PROGRAM) === undefined) throw new GspotError('install', NODE_MISSING_MESSAGE);
    const { root } = install.session;
    const { toolPackageManager, writer } = install;
    const path = buildLockfilePath(toolPackageManager.name);
    assertSettingsFree(install);
    writer.deleteTree(GSPOT_PATHS.nodeModules);
    if (writer.readStats(path) !== undefined) writer.deleteFile(path);
    const installArguments = new Set<string>(PACKAGE_MANAGER_ARGUMENTS.npm.install);
    // The one run resolves and installs, so it takes the arguments that the lock run and the install run share.
    const lockArguments = PACKAGE_MANAGER_ARGUMENTS.npm.lockfile.filter((argument) => installArguments.has(argument));
    const run = await runPackageManager(install, {
        runFolder: join(root, GSPOT_FOLDER),
        commandArguments: buildReleaseAgeCommand(lockArguments, toolPackageManager, install.releaseAgeDays),
        failure: INSTALL_FAILURE,
    });
    const refusal = formatRerunMessage(DELETED_LOCKFILE_MESSAGE, install.rerun);
    try {
        assertCredentialFreeLockfile(readFileSync(join(root, path), 'utf8'), run.credentials, refusal);
    } catch (error) {
        writer.deleteFile(path);
        throw error;
    }
    return formatInstalledTools(install);
}

export async function installNpmTools(install: NpmToolInstall): Promise<string> {
    const { root } = install.session;
    const packageManager = install.toolPackageManager;
    assertSettingsFree(install);
    const installArguments = PACKAGE_MANAGER_ARGUMENTS[packageManager.name].install;
    await runPackageManager(install, {
        runFolder: join(root, GSPOT_FOLDER),
        // pnpm holds new releases back by default, so its install needs the hold and the exclusions of the lock step.
        commandArguments:
            packageManager.name === 'pnpm'
                ? buildReleaseAgeCommand(installArguments, packageManager, install.releaseAgeDays)
                : [...installArguments],
        failure: INSTALL_FAILURE,
    });
    return formatInstalledTools(install);
}
