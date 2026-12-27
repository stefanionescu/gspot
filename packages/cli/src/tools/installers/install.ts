import { getTable } from '#cli/settings/tables.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { getRootScope } from '#cli/settings/scopes.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { installHooks } from '#cli/tools/installers/hooks.ts';
import { readToolBinPaths } from '#cli/tools/programs/mise.ts';
import { buildToolProjects } from '#cli/tools/project-files.ts';
import { findMisePin, findPackagePin } from '#cli/tools/pins.ts';
import { installGrammars } from '#cli/tools/installers/grammars.ts';
import { installValePackages } from '#cli/tools/installers/vale.ts';
import { findMissingBuild, listDistinctTools } from '#cli/manifests/tools.ts';
import { readRegistryEnvironment } from '#cli/tools/installers/npm/registry.ts';
import { readPythonIndexSettings } from '#cli/tools/installers/python/indexes.ts';
import { installMiseTools, reinstallMiseTools } from '#cli/tools/installers/mise.ts';
import type { Session, BrokenTool, ToolInstall, InstallResult } from '#cli/types/tools.ts';
import { readToolPackageManager, assertPackageManagerVersion } from '#cli/tools/installers/npm/package-manager.ts';
import { readToolInspection, buildToolAvailability, readUncachedToolInspection } from '#cli/tools/programs/inspect.ts';

import {
    repairToolProjects,
    isEveryLockfileFresh,
    installNpmToolProject,
    isEveryEnvironmentReady,
    installPythonToolProjects,
} from '#cli/tools/installers/projects.ts';

async function listBrokenTools(install: ToolInstall, tools: Tool[], miseBinPaths: string[]): Promise<BrokenTool[]> {
    const { session } = install;
    const inspected = await Promise.all(
        tools
            .filter((tool) => findMissingBuild(tool) === undefined)
            .map(async (tool) => ({
                tool,
                inspection: await readUncachedToolInspection(
                    { ...session, miseBinPaths, runsVersionCommand: true },
                    tool,
                ),
            })),
    );
    return inspected.filter(
        ({ tool, inspection }) => 'status' in buildToolAvailability(tool, inspection, session.toolCache),
    );
}

async function repairTools(install: ToolInstall, tools: Tool[], miseBinPaths: string[]): Promise<string[]> {
    const broken = await listBrokenTools(install, tools, miseBinPaths);
    if (broken.length === 0) return [];
    await repairToolProjects(
        install,
        miseBinPaths,
        broken.map(({ tool }) => tool),
    );
    await reinstallMiseTools(
        install,
        broken.flatMap(({ tool }) => findMisePin(tool) ?? []),
    );
    const failed = await listBrokenTools(install, tools, miseBinPaths);
    return failed.map(({ tool, inspection }) => {
        const reason = inspection.note ?? `gspot found ${inspection.found ?? 'no program'}`;
        const toolName = tool.version === undefined ? tool.name : `${tool.name} ${tool.version}`;
        return `${toolName} still fails after a forced install. ${reason}`;
    });
}

async function isEveryToolInstalled(install: ToolInstall): Promise<boolean> {
    const { session, checkTools } = install;
    if (!isEveryLockfileFresh(install)) return false;
    const search = { ...session, runsVersionCommand: true };
    const availabilities = await Promise.all(
        install.tools
            .filter(
                (tool) =>
                    findMissingBuild(tool) === undefined &&
                    (findPackagePin(tool) !== undefined ||
                        (findMisePin(tool) !== undefined && checkTools.has(tool.name))),
            )
            .map(async (tool) =>
                buildToolAvailability(tool, await readToolInspection(search, tool, session.root), session.toolCache),
            ),
    );
    if (availabilities.some((availability) => 'status' in availability)) return false;
    const { paths } = await readToolBinPaths(session);
    return isEveryEnvironmentReady(install, paths);
}

async function installMissingTools(install: ToolInstall): Promise<Pick<InstallResult, 'installed' | 'missing'>> {
    const { session } = install;
    if (await isEveryToolInstalled(install)) {
        const { paths } = await readToolBinPaths(session);
        const added = [await installValePackages(install, paths), await installGrammars(install)];
        return { installed: added.filter(Boolean), missing: [] };
    }
    // Both steps run to the end before a failure stops the install, so no package manager writes after it.
    const [miseRun, npmRun] = await Promise.allSettled([installMiseTools(install), installNpmToolProject(install)]);
    if (miseRun.status === 'rejected') throw miseRun.reason;
    if (npmRun.status === 'rejected') throw npmRun.reason;
    const mise = miseRun.value;
    const python = await installPythonToolProjects(install, mise.binPaths);
    const installed = [
        mise.installed,
        ...npmRun.value.installed,
        ...python.installed,
        await installValePackages(install, mise.binPaths),
        await installGrammars(install),
    ];
    const tools = [...mise.tools, ...npmRun.value.tools, ...python.tools];
    const broken = await repairTools(install, tools, mise.binPaths);
    return { installed: installed.filter(Boolean), missing: [mise.note, ...broken].filter(Boolean) };
}

export async function buildToolInstall(
    session: Session,
    input: Pick<ToolInstall, 'runsProjectInstall' | 'rerun'>,
): Promise<ToolInstall> {
    const configurations = session.toolConfigurations;
    const steps: Array<readonly string[]> = [];
    const tools = listDistinctTools(configurations);
    const toolPackageManager = await readToolPackageManager(session, steps);
    return {
        session,
        toolPackageManager,
        // A repository without npm tools installs without reading npm settings, so a broken .npmrc does not stop it.
        registryEnvironment: toolPackageManager === undefined ? {} : await readRegistryEnvironment(session.root),
        pythonIndexSettings: readPythonIndexSettings(session.root),
        releaseAgeDays: getTable(getRootScope(session.scopes).settings, 'dependencies').min_release_age_days,
        ...input,
        checkTools: session.listHostTools(),
        fileSystem: openFileSystem(session.root),
        generated: { files: buildToolProjects(session) },
        tools,
        steps,
    };
}

/**
Install the tools in their tool projects, inspect each one, reinstall the ones that fail, and set the hooks of this
clone. The caller writes the tool projects first, with the other generated files. When every tool already passes,
install only adds the Vale packages and grammars that are missing. A message that asks for another run names `rerun`,
the command that repeats the install.
*/
export async function installTools(
    session: Session,
    input: Pick<ToolInstall, 'runsProjectInstall' | 'rerun'>,
): Promise<InstallResult> {
    const install = await buildToolInstall(session, input);
    const { steps } = install;
    await assertPackageManagerVersion(install);
    const { installed, missing } = await installMissingTools(install);
    const hooks = await installHooks(session, steps);
    if (hooks.write !== undefined) installed.push(hooks.note);
    const notes = hooks.write === undefined && hooks.note !== '' ? [hooks.note] : [];
    return { installed, missing, notes, steps };
}
