import { CheckStop } from '#cli/system/errors.ts';
import { findTool } from '#cli/manifests/tools.ts';
import type { Tool } from '#cli/types/manifests.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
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
    const [program, ...programArguments] = command;
    if (program === undefined) throw new Error(`${planned.check.id} runs an empty command.`);
    const tool: Tool = findTool(readConfigurations().values(), program) ?? {
        name: program,
        kind: 'program',
        system: true,
        installers: {},
    };
    const found = await findLaunchTools(session, { tool, secondaryTools: planned.secondaryTools, cwd });
    if ('status' in found)
        throw new CheckStop(found.status === 'missing' ? 'missing' : 'error', found.note, { missing: found.missing });
    const setup = buildCommandSetup(session, planned, { root: session.root, cwd });
    const commandArguments = [...readToolCommandPrefix(session.toolsRoot, tool, found.path), ...programArguments];
    const { result, failure } = await runPooledToolProcess(session, commandArguments, {
        ...launch,
        cwd,
        env: addToolFolders({ ...setup.env, ...env }, found.folders),
        name: tool.name,
    });
    if (failure !== undefined)
        throw new CheckStop(failure.status === 'missing' ? 'missing' : 'error', failure.note, {
            missing: failure.missing,
        });
    return result;
}
