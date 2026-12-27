import { join } from 'node:path';
import { statSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { remember } from '#cli/system/cache.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { FileSystem } from '#cli/types/system.ts';
import { readUnlessMissing } from '#cli/system/paths.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { MISE_PRESENCE } from '#cli/tools/programs/mise.ts';
import { runInstallStep } from '#cli/tools/installers/steps.ts';
import { isMiseLockfileFresh } from '#cli/tools/installers/mise.ts';
import { listExecutablePaths } from '#cli/tools/programs/locate.ts';
import { listProgramPaths } from '#cli/system/processes/programs.ts';
import { selectLockfileName } from '#cli/tools/installers/npm/lockfiles.ts';
import { writePlans, planReplacements } from '#cli/repository/files/writes.ts';
import type { ReplacementRequest, ToolPackageManagerName } from '#cli/types/repository.ts';
import { listMisePins, findPackagePin, listPackagePins, listNpmProjectPins } from '#cli/tools/pins.ts';
import { hasLockedPythonPins, hasAllowedPythonOrigins } from '#cli/tools/installers/python/lockfiles.ts';
import { UV_PROGRAM, GSPOT_FOLDER, MISE_PROGRAM, PYTHON_ENVIRONMENT_FOLDER } from '#cli/config/system.ts';

import {
    isPinLocked,
    parseUvLockfile,
    parseToolLockfile,
    parseRootDependencies,
} from '#cli/parsers/projects/tool-lockfiles.ts';
import {
    installNpmTools,
    planNpmLockfile,
    isNpmLockfileFresh,
    installUnlockedNpmTools,
} from '#cli/tools/installers/npm/project.ts';
import {
    UV_CHECK_FLAG,
    UV_REINSTALL_FLAG,
    PYTHON_TOOL_PROJECT,
    UV_PROJECT_INSTALL_ARGUMENTS,
} from '#cli/config/tools/installers.ts';
import type {
    Session,
    ToolInstall,
    GeneratedFile,
    StaleLockfile,
    NpmToolInstall,
    ToolProjectsInstall,
} from '#cli/types/tools.ts';
import {
    installPythonTools,
    planPythonLockfile,
    installPythonProjects,
    listLockedPythonProjects,
} from '#cli/tools/installers/python/project.ts';

function findStaleMiseLockfile(
    fileSystem: FileSystem,
    configurations: Session['toolConfigurations'],
): StaleLockfile | undefined {
    const path = GSPOT_PATHS.miseLockfile;
    const saved = fileSystem.read(path);
    if (isMiseLockfileFresh(listMisePins(configurations), saved?.bytes.toString('utf8'))) return undefined;
    return { path, kind: saved === undefined ? 'absent' : 'changed' };
}

function findStaleNpmLockfile(
    fileSystem: FileSystem,
    packageManager: ToolPackageManagerName,
    session: Pick<Session, 'scopes' | 'toolConfigurations'>,
): StaleLockfile | undefined {
    const lockfile = selectLockfileName(packageManager);
    const path = `${GSPOT_FOLDER}/${selectLockfileName(packageManager)}`;
    const saved = fileSystem.read(path);
    if (saved === undefined) return { path, kind: 'absent' };
    const dependencies = listNpmProjectPins(session);
    const document = parseToolLockfile(lockfile, saved.bytes.toString('utf8'), packageManager);
    return document !== undefined &&
        isDeepStrictEqual(parseRootDependencies(packageManager, document), dependencies) &&
        Object.entries(dependencies).every((pin) => isPinLocked(packageManager, document, pin))
        ? undefined
        : { path, kind: 'changed' };
}

function findStalePythonLockfile(
    fileSystem: FileSystem,
    configurations: Session['toolConfigurations'],
): StaleLockfile | undefined {
    const path = GSPOT_PATHS.uvLockfile;
    const saved = fileSystem.read(path);
    if (saved === undefined) return { path, kind: 'absent' };
    const document = parseUvLockfile(path, saved.bytes.toString('utf8'));
    const isFresh =
        document !== undefined &&
        hasLockedPythonPins({ ...PYTHON_TOOL_PROJECT, dependencies: listPackagePins(configurations).python }, document);
    return isFresh ? undefined : { path, kind: 'changed' };
}

function isPythonLockfileFresh(install: ToolInstall): boolean {
    const saved = install.fileSystem.read(GSPOT_PATHS.uvLockfile);
    if (saved === undefined) return false;
    const document = parseUvLockfile(GSPOT_PATHS.uvLockfile, saved.bytes.toString('utf8'));
    return (
        document !== undefined &&
        hasLockedPythonPins(
            { ...PYTHON_TOOL_PROJECT, dependencies: listPackagePins(install.session.toolConfigurations).python },
            document,
        ) &&
        hasAllowedPythonOrigins(document, install.pythonIndexSettings.settings, install.releaseAgeDays)
    );
}

async function findUvPath(install: ToolInstall, miseBinPaths: string[]): Promise<string | undefined> {
    const { toolCache, workTree, settings } = install.session;
    if (
        !remember(toolCache, MISE_PRESENCE, MISE_PROGRAM, () => listProgramPaths(MISE_PROGRAM)[0] !== undefined) &&
        listProgramPaths(UV_PROGRAM)[0] === undefined
    )
        return undefined;
    const search = { folders: [], miseBinPaths, toolCache, timeoutSeconds: settings.tool_timeout_seconds };
    const { paths } = await listExecutablePaths(workTree, UV_PROGRAM, search);
    return paths[0] ?? UV_PROGRAM;
}

/**
Install the npm tool project. Bun keeps the packages that a new lockfile drops, so a changed lockfile installs into an
empty node_modules folder.
*/
async function installNpmProject(install: NpmToolInstall, lockfiles: ReplacementRequest[]): Promise<string> {
    const lockfile = `${GSPOT_FOLDER}/${selectLockfileName(install.toolPackageManager.name)}`;
    const plan = lockfiles.find(({ path }) => path === lockfile);
    if (plan !== undefined && plan.previous?.bytes.equals(plan.next.bytes) !== true)
        install.fileSystem.deleteTree(GSPOT_PATHS.nodeModules);
    return installNpmTools(install);
}

export async function isEveryEnvironmentReady(install: ToolInstall, miseBinPaths: string[]): Promise<boolean> {
    const { root } = install.session;
    const folders = listLockedPythonProjects(install.session);
    if (folders.length === 0 || install.runsProjectInstall === false) return true;
    const uvPath = await findUvPath(install, miseBinPaths);
    if (uvPath === undefined) return false;
    const results = await Promise.all(
        folders.map(async (folder) => {
            if (
                readUnlessMissing(() => statSync(join(root, folder, PYTHON_ENVIRONMENT_FOLDER)))?.isDirectory() !== true
            )
                return false;
            const command = [uvPath, ...UV_PROJECT_INSTALL_ARGUMENTS, UV_CHECK_FLAG];
            const result = await runInstallStep(install, command, { cwd: join(root, folder) });
            return result.code === 0;
        }),
    );
    return results.every(Boolean);
}

/**
List the state of each tool project lockfile: whether it exists and names every pin at its version. It resolves and
writes nothing, and it reads no package manager settings. With no mise on PATH, gspot install cannot write the mise
lockfile, so that lockfile counts as current.
*/
export function listStaleLockfiles(
    session: Pick<Session, 'root' | 'scopes' | 'toolCache' | 'toolPackageManager' | 'toolConfigurations'>,
    generated: GeneratedFile[],
): StaleLockfile[] {
    const { root, toolCache, toolPackageManager, toolConfigurations } = session;
    const projects = new Set(generated.map((file) => file.path));
    const fileSystem = openFileSystem(root);
    const lockfiles: Array<StaleLockfile | undefined> = [];
    if (
        projects.has(GSPOT_PATHS.miseProject) &&
        remember(toolCache, MISE_PRESENCE, MISE_PROGRAM, () => listProgramPaths(MISE_PROGRAM)[0] !== undefined)
    )
        lockfiles.push(findStaleMiseLockfile(fileSystem, toolConfigurations));
    if (toolPackageManager !== undefined && projects.has(GSPOT_PATHS.npmProject))
        lockfiles.push(findStaleNpmLockfile(fileSystem, toolPackageManager, session));
    if (projects.has(GSPOT_PATHS.pythonProject))
        lockfiles.push(findStalePythonLockfile(fileSystem, toolConfigurations));
    return lockfiles.filter((lockfile): lockfile is StaleLockfile => lockfile !== undefined);
}

/**
Tell whether install can keep every tool lockfile. It reads what a lock run reads and `listStaleLockfiles` does not:
the npm registry settings, the uv indexes, and the release age.
*/
export function isEveryLockfileFresh(install: ToolInstall): boolean {
    const { session, fileSystem, toolPackageManager } = install;
    const configurations = session.toolConfigurations;
    if (
        remember(
            session.toolCache,
            MISE_PRESENCE,
            MISE_PROGRAM,
            () => listProgramPaths(MISE_PROGRAM)[0] !== undefined,
        ) &&
        findStaleMiseLockfile(fileSystem, configurations) !== undefined
    )
        return false;
    if (toolPackageManager !== undefined && !isNpmLockfileFresh({ ...install, toolPackageManager })) return false;
    if (install.generated.files.every((file) => file.path !== GSPOT_PATHS.pythonProject)) return true;
    return isPythonLockfileFresh(install);
}

/**
Resolve the npm tool lockfile, then install the frozen npm tool project. A changed lockfile installs into an empty
node_modules folder. With npm, a missing or stale lockfile resolves and installs in one npm run. The npm project needs
no tool that mise installs, so it can install beside them.
*/
export async function installNpmToolProject(install: ToolInstall): Promise<ToolProjectsInstall> {
    const { fileSystem, tools, toolPackageManager } = install;
    if (toolPackageManager === undefined) return { installed: [], tools: [] };
    const npm = { ...install, toolPackageManager };
    const npmTools = tools.filter((tool) => tool.system !== true && findPackagePin(tool)?.kind === 'npm');
    const project = install.generated.files.find((file) => file.path === GSPOT_PATHS.npmProject);
    if (project !== undefined && toolPackageManager.name === 'npm' && !isNpmLockfileFresh(npm))
        return { installed: [await installUnlockedNpmTools(npm)], tools: npmTools };
    const lockfiles = project === undefined ? [] : [await planNpmLockfile(npm, project)];
    writePlans(fileSystem, planReplacements(fileSystem, lockfiles));
    return { installed: [await installNpmProject(npm, lockfiles)], tools: npmTools };
}

export async function installPythonToolProjects(
    install: ToolInstall,
    miseBinPaths: string[],
): Promise<ToolProjectsInstall> {
    const { session, fileSystem, tools } = install;
    const uvPath = await findUvPath(install, miseBinPaths);
    if (uvPath === undefined) return { installed: [], tools: [] };
    const installed: string[] = [];
    const project = install.generated.files.find((file) => file.path === GSPOT_PATHS.pythonProject);
    const lockfiles = project === undefined ? [] : [await planPythonLockfile(install, project, uvPath)];
    writePlans(fileSystem, planReplacements(fileSystem, lockfiles));
    if (listPackagePins(session.toolConfigurations).python.length > 0)
        installed.push(await installPythonTools(install, uvPath));
    if (install.runsProjectInstall !== false) installed.push(...(await installPythonProjects(install, uvPath)));
    return {
        installed,
        tools: tools.filter((tool) => tool.system !== true && findPackagePin(tool)?.kind === 'python'),
    };
}

export async function repairToolProjects(install: ToolInstall, miseBinPaths: string[], tools: Tool[]): Promise<void> {
    const kinds = new Set(tools.map((tool) => findPackagePin(tool)?.kind));
    const { toolPackageManager } = install;
    if (toolPackageManager !== undefined && kinds.has('npm')) {
        install.fileSystem.deleteTree(GSPOT_PATHS.nodeModules);
        await installNpmTools({ ...install, toolPackageManager });
    }
    const uvPath = kinds.has('python') ? await findUvPath(install, miseBinPaths) : undefined;
    if (uvPath !== undefined) await installPythonTools(install, uvPath, [UV_REINSTALL_FLAG]);
}
