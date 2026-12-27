import { existsSync } from 'node:fs';
import { remember } from '#cli/system/cache.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { join, dirname, relative } from 'node:path';
import { findLocalPath } from '#cli/system/paths.ts';
import type { RunCache } from '#cli/types/system.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { findMisePin, findPackagePin } from '#cli/tools/pins.ts';
import { GSPOT_FOLDER, MISE_PROGRAM } from '#cli/config/system.ts';
import { listProjectPaths } from '#cli/repository/files/tracked.ts';
import { listProgramPaths } from '#cli/system/processes/programs.ts';
import { buildInstallCommand } from '#cli/repository/projects/runner.ts';
import { MISE_PRESENCE, readToolBinPaths } from '#cli/tools/programs/mise.ts';
import { detectPackageManager } from '#cli/repository/projects/package-manager.ts';
import { readToolVersion, detectVersionState } from '#cli/tools/programs/versions.ts';
import { readToolProjectPackage, findInstalledDependency } from '#cli/tools/programs/packages.ts';
import { readPackageJson, listInstalledDependencies } from '#cli/parsers/projects/dependencies.ts';
import { listExecutablePaths, listRepositoryExecutablePaths } from '#cli/tools/programs/locate.ts';

import {
    PNPM_WORKSPACE_FILE,
    PNPM_WORKSPACE_INSTALL,
    PACKAGE_MANAGER_RUNNERS,
} from '#cli/config/repository/projects.ts';
import {
    INSTALL_HELP,
    MISE_INSTALL_URL,
    ROOT_FOLDER_NAME,
    AVAILABLE_TOOL_STATES,
    PROJECT_DEPENDENCIES_MESSAGE,
} from '#cli/config/tools/programs.ts';
import type {
    ToolSearch,
    ToolFolders,
    InspectedTool,
    ToolInspection,
    ToolAvailability,
    ToolLookupSession,
    InstalledDependency,
} from '#cli/types/tools.ts';

const TOOL_LOOKUPS = Symbol('tool lookups');

/**
Tell whether the package.json of the working folder lists a package. The working folder can sit outside the
repository, so the read stays in that folder. An error names the file by its path from the repository root, or by its
absolute path outside the repository.
*/
function isProjectDependency(folders: ToolFolders, name: string): boolean {
    const packagePath = join(folders.cwd, PACKAGE_JSON);
    const project = readPackageJson(
        dirname(packagePath),
        PACKAGE_JSON,
        findLocalPath(folders.root, packagePath) ?? packagePath,
    );
    return project !== undefined && listInstalledDependencies(project)[name] !== undefined;
}

function buildProjectInstallHelp(folders: ToolFolders & Pick<ToolSearch, 'repository'>, name: string): string {
    const { root, cwd, repository } = folders;
    if (isProjectDependency(folders, name)) {
        const scopePath = relative(root, cwd);
        return PROJECT_DEPENDENCIES_MESSAGE.replace('{folder}', () =>
            scopePath === '' ? ROOT_FOLDER_NAME : scopePath,
        );
    }
    const packageManager = detectPackageManager(root, listProjectPaths(repository), repository.files);
    // pnpm refuses a plain add in the folder that holds its workspace file.
    const installCommand =
        packageManager.name === 'pnpm' && existsSync(join(cwd, PNPM_WORKSPACE_FILE))
            ? PNPM_WORKSPACE_INSTALL
            : PACKAGE_MANAGER_RUNNERS[packageManager.name].installCommand;
    return `Run ${buildInstallCommand(installCommand, name)}.`;
}

/**
Say how to replace an outdated system tool. It needs a newer version, so the help names the minimum instead of the
install command or the node_modules folder, and names package.json when the project lists the tool there.
*/
function buildOutdatedInstallHelp(tool: Tool, inspection: ToolInspection, folders: ToolFolders | undefined): string {
    const name = tool.installers['npm']?.name ?? tool.name;
    const minimum = inspection.minimumVersion ?? '?';
    if (folders !== undefined && isProjectDependency(folders, name))
        return `Raise ${name} to ${minimum} or later in package.json, then install the project dependencies.`;
    return `Install ${tool.name} ${minimum} or later.`;
}

function buildSystemInstallHelp(
    tool: Tool,
    inspection: ToolInspection,
    folders: (ToolFolders & Pick<ToolSearch, 'repository'>) | undefined,
): string {
    if (tool.install_help !== undefined) return tool.install_help;
    if (inspection.state === 'outdated') return buildOutdatedInstallHelp(tool, inspection, folders);
    const npm = tool.installers['npm'];
    return npm === undefined || folders === undefined
        ? `Install ${tool.name}.`
        : buildProjectInstallHelp(folders, npm.name);
}

function buildInstallHelp(
    tool: Tool,
    inspection: ToolInspection,
    toolCache: RunCache,
    folders?: ToolFolders & Pick<ToolSearch, 'repository'>,
): string {
    const toolProjectPackage = findPackagePin(tool);
    if (toolProjectPackage === undefined && tool.system === true)
        return buildSystemInstallHelp(tool, inspection, folders);
    if (
        toolProjectPackage === undefined &&
        !remember(toolCache, MISE_PRESENCE, MISE_PROGRAM, () => listProgramPaths(MISE_PROGRAM)[0] !== undefined)
    ) {
        const toolName = tool.version === undefined ? tool.name : `${tool.name} ${tool.version}`;
        return `Install mise (${MISE_INSTALL_URL}), or install ${toolName} yourself.`;
    }
    return INSTALL_HELP;
}

function buildPackageInspection(inspected: InspectedTool, path: string, found: string): ToolInspection {
    const { tool, want } = inspected;
    const minimum = tool.min_version ?? tool.version ?? found;
    const state = tool.system !== true && tool.version === undefined ? 'ok' : detectVersionState(found, want, minimum);
    return { name: tool.name, state, path, found, minimumVersion: minimum, want };
}

async function readPackageCommandInspection(inspected: InspectedTool, command: string[]): Promise<ToolInspection> {
    const { root, cwd, tool, timeoutSeconds, toolCache } = inspected;
    const program = command[0] as string;
    const commandArguments = command.slice(1);
    const { paths } = await listExecutablePaths(root, program, {
        timeoutSeconds,
        toolCache,
        cancelSignal: inspected.cancelSignal,
        folders: [cwd, root],
    });
    const [path] = paths;
    return path === undefined
        ? inspected.missing
        : readExecutablePathInspection({ ...inspected, tool: { ...tool, version_command: commandArguments } }, path);
}

async function readPackageInspection(inspected: InspectedTool): Promise<ToolInspection> {
    const { root, cwd, tool } = inspected;
    if (tool.system === true && tool.version_command !== undefined)
        return readPackageCommandInspection(inspected, tool.version_command);
    const name = tool.installers['npm'] === undefined ? tool.name : tool.installers['npm'].name;
    let installed: InstalledDependency | undefined;
    if (tool.system === true) {
        installed = findInstalledDependency(root, join(relative(root, cwd), PACKAGE_JSON), name);
    } else {
        const path = join(root, GSPOT_PATHS.nodeModules, name, PACKAGE_JSON);
        installed = { path, version: readToolProjectPackage(root, path)?.version };
    }
    return installed?.version === undefined
        ? inspected.missing
        : buildPackageInspection(inspected, installed.path, installed.version);
}

async function readExecutablePathInspection(inspected: InspectedTool, path: string): Promise<ToolInspection> {
    const { tool, want } = inspected;
    if (want === undefined && tool.version_command === undefined && tool.min_version === undefined)
        return { name: tool.name, state: 'system', path };
    const read = await readToolVersion(inspected, path);
    if ('state' in read) return { name: tool.name, path, want, ...read };
    const minimum = tool.min_version ?? want;
    const state = detectVersionState(read.version, want, minimum);
    return {
        name: tool.name,
        state,
        path,
        found: read.version,
        want,
        minimumVersion: minimum,
    };
}

async function readProjectExecutableInspection(inspected: InspectedTool): Promise<ToolInspection | undefined> {
    const { root, cwd, tool, timeoutSeconds, toolCache } = inspected;
    if (tool.system !== true) return undefined;
    const toolProjectPackage = findPackagePin(tool);
    if (toolProjectPackage === undefined) return undefined;
    const [project] = listRepositoryExecutablePaths(root, tool.name, { folders: [cwd, root] });
    if (project !== undefined) return readExecutablePathInspection(inspected, project);
    const { paths } = await listExecutablePaths(root, tool.name, {
        timeoutSeconds,
        toolCache,
        folders: [cwd, root],
        toolFolderKind: toolProjectPackage.kind,
        cancelSignal: inspected.cancelSignal,
    });
    const [toolProjectPath] = paths;
    if (toolProjectPath !== undefined)
        return readExecutablePathInspection(
            { ...inspected, want: tool.version ?? toolProjectPackage.version },
            toolProjectPath,
        );
    return undefined;
}

/**
Pick what the search for a program says. A refused mise lookup is why a program that mise installs is absent, so its
note stays unless the system search path holds a program that the pin accepts.
*/
function selectSearchInspection(
    inspected: InspectedTool,
    found: ToolInspection | undefined,
    failure: string | undefined,
): ToolInspection {
    const isRefused = inspected.tool.system !== true && inspected.missing.note !== undefined;
    if (found !== undefined) return isRefused && !AVAILABLE_TOOL_STATES.has(found.state) ? inspected.missing : found;
    return failure === undefined || isRefused ? inspected.missing : { ...inspected.missing, note: failure };
}

async function readExecutableInspection(inspected: InspectedTool): Promise<ToolInspection> {
    const { root, cwd, tool, timeoutSeconds, toolCache, miseBinPaths } = inspected;
    const project = await readProjectExecutableInspection(inspected);
    if (project !== undefined) return project;
    const isExternal = tool.system === true;
    const search = isExternal
        ? { folders: [cwd, root] }
        : {
              folders: [join(root, GSPOT_FOLDER)],
              miseBinPaths,
              toolFolderKind: findPackagePin(tool)?.kind,
          };
    const { paths, failure } = await listExecutablePaths(root, tool.name, {
        timeoutSeconds,
        toolCache,
        cancelSignal: inspected.cancelSignal,
        ...search,
    });
    const [path] = paths;
    const found = path === undefined ? undefined : await readExecutablePathInspection(inspected, path);
    return selectSearchInspection(inspected, found, failure);
}

function formatMissingProgram(tool: Tool, inspection: ToolInspection, toolCache: RunCache): string {
    const isMiseTool = findMisePin(tool) !== undefined;
    const isMiseMissing =
        isMiseTool &&
        inspection.state === 'missing' &&
        !remember(toolCache, MISE_PRESENCE, MISE_PROGRAM, () => listProgramPaths(MISE_PROGRAM)[0] !== undefined);
    if (isMiseMissing) return 'mise is not on PATH.';
    const toolName = tool.version === undefined ? tool.name : `${tool.name} ${tool.version}`;
    return `${toolName} is not installed.`;
}

/**
Find the folders of a tool in the work tree. A working folder inside the repository maps to the same folder under the
work tree, and one outside the repository stays as it is.
*/
function findToolFolders(search: ToolSearch): Pick<InspectedTool, 'root' | 'cwd'> {
    const { root } = search;
    const cwd = search.cwd ?? root;
    const workTree = search.workTree ?? root;
    const localCwd = findLocalPath(root, cwd);
    return { root: workTree, cwd: localCwd === undefined ? cwd : join(workTree, localCwd) };
}

function buildInspectedTool(search: ToolSearch, tool: Tool): InspectedTool {
    const want = tool.system === true ? undefined : tool.version;
    const missing: ToolInspection = { name: tool.name, state: 'missing', want };
    return {
        ...findToolFolders(search),
        tool,
        missing:
            search.miseFailure === undefined || findMisePin(tool) === undefined
                ? missing
                : { ...missing, note: search.miseFailure },
        timeoutSeconds: search.settings.tool_timeout_seconds,
        cancelSignal: search.cancelSignal,
        toolCache: search.toolCache,
        want,
        miseBinPaths: search.miseBinPaths,
        runsVersionCommand: search.runsVersionCommand,
    };
}

export function formatUnavailableNote(tool: Tool, inspection: ToolInspection, toolCache: RunCache): string {
    const help = inspection.help ?? buildInstallHelp(tool, inspection, toolCache);
    if (inspection.state === 'missing' && inspection.path === undefined && inspection.note !== undefined)
        return inspection.note;
    return inspection.state === 'outdated'
        ? `${tool.name} ${inspection.found ?? '?'} is below ${inspection.minimumVersion ?? '?'}. ${help}`
        : `${formatMissingProgram(tool, inspection, toolCache)} ${help}`;
}

export async function readUncachedToolInspection(search: ToolSearch, tool: Tool): Promise<ToolInspection> {
    search.cancelSignal?.throwIfAborted();
    const inspected = buildInspectedTool(search, tool);
    const inspection = await (tool.kind === 'package'
        ? readPackageInspection(inspected)
        : readExecutableInspection(inspected));
    search.cancelSignal?.throwIfAborted();
    if (inspection.state === 'ok') return inspection;
    const folders = { root: search.root, cwd: search.cwd ?? search.root, repository: search.repository };
    return { ...inspection, help: buildInstallHelp(tool, inspection, search.toolCache, folders) };
}

/**
Read the inspection of one tool once per run. The working folder counts only for a system tool, which a project can
supply. Only a tool that mise installs waits for the bin paths that mise lists.
*/
export function readToolInspection(session: ToolLookupSession, tool: Tool, cwd: string): Promise<ToolInspection> {
    const folder = tool.system === true ? relative(session.root, cwd) : '';
    const isMiseTool = findMisePin(tool) !== undefined;
    return remember(session.toolCache, TOOL_LOOKUPS, JSON.stringify([folder, tool]), async () => {
        const { paths, failure } = isMiseTool ? await readToolBinPaths(session) : { paths: [], failure: undefined };
        session.cancelSignal?.throwIfAborted();
        return readUncachedToolInspection({ ...session, cwd, miseBinPaths: paths, miseFailure: failure }, tool);
    });
}

export function buildToolAvailability(tool: Tool, inspection: ToolInspection, toolCache: RunCache): ToolAvailability {
    if (AVAILABLE_TOOL_STATES.has(inspection.state) && inspection.path !== undefined) return { path: inspection.path };
    return inspection.state === 'error'
        ? { status: 'error', note: inspection.note ?? `gspot could not read the version of ${tool.name}.` }
        : { status: 'missing', note: formatUnavailableNote(tool, inspection, toolCache), missing: 'tool' };
}
