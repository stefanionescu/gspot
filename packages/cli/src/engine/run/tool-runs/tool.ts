import { CheckStop } from '#cli/system/errors.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { findCommandTool } from '#cli/manifests/tools.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import type { CheckSession } from '#cli/types/engine/run.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { listSecondaryTools } from '#cli/engine/plan/tools.ts';
import type { CheckToolOptions } from '#cli/types/engine/tool-runs.ts';
import { readToolCommandPrefix } from '#cli/tools/programs/packages.ts';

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
    const secondaryTools = listSecondaryTools(planned.scope, planned.check);
    const found = await findLaunchTools(session, { tool, secondaryTools, cwd });
    if ('status' in found) throw new CheckStop(found.status === 'missing' ? 'missing' : 'error', found.note);
    const setup = buildCommandSetup(session, planned, { root: session.root, cwd });
    const commandArguments = [...readToolCommandPrefix(session.toolsRoot, tool, found.path), ...command.slice(1)];
    const { result, failure } = await runPooledToolProcess(session, commandArguments, {
        ...launch,
        cwd,
        env: addToolFolders({ ...setup.env, ...env }, found.folders),
        name: tool.name,
    });
    if (failure !== undefined) throw new CheckStop(failure.status === 'missing' ? 'missing' : 'error', failure.note);
    return result;
}
