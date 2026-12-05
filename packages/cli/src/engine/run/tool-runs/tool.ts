import type { SpawnResult } from '#cli/types/system.ts';
import { findCommandTool } from '#cli/manifests/tools.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { buildFailureStop } from '#cli/engine/run/tool-runs/check.ts';
import { readToolCommandPrefix } from '#cli/tools/programs/packages.ts';
import type { CheckSession, PlannedCheck, CheckToolOptions } from '#cli/types/engine.ts';

import {
    addToolFolders,
    findLaunchTools,
    buildCommandSetup,
    runPooledToolProcess,
} from '#cli/engine/run/tool-runs/launch.ts';

export async function runCheckTool(
    session: CheckSession,
    planned: PlannedCheck,
    command: readonly string[],
    options: CheckToolOptions,
): Promise<SpawnResult> {
    const { cwd, env, ...launch } = options;
    const tool = findCommandTool(readConfigurations().values(), command[0] as string);
    const found = await findLaunchTools(session, { tool, secondaryTools: planned.secondaryTools, cwd });
    if ('status' in found) throw buildFailureStop(found);
    const setup = buildCommandSetup(session, planned, { root: session.root, cwd });
    const commandArguments = [...readToolCommandPrefix(session.toolsRoot, tool, found.path), ...command.slice(1)];
    const { result, failure } = await runPooledToolProcess(session, commandArguments, {
        ...launch,
        cwd,
        env: addToolFolders({ ...setup.env, ...env }, found.folders),
        name: tool.name,
    });
    if (failure !== undefined) throw buildFailureStop(failure);
    return result;
}
