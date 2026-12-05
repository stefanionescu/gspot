import { CheckStop } from '#cli/system/errors.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { getSessionTool } from '#cli/manifests/read.ts';
import { lookUpTool } from '#cli/tools/programs/inspect.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { listSecondaryTools } from '#cli/engine/plan/tools.ts';
import { selectCheckCommand } from '#cli/engine/plan/coverage.ts';
import { RAN_STATUSES, MISSING_GENERATED_FILE_MESSAGE } from '#cli/config/engine.ts';
import type { CheckCode, CheckResult, CheckSession, CommandLaunch } from '#cli/types/engine/run.ts';
import type { CommandRun, CommandBatch, CommandCheckOptions } from '#cli/types/engine/tool-runs.ts';
import { measureSpan, buildBaseResult, mergeCheckResults, restoreCommandPaths } from '#cli/engine/results.ts';
import { selectCommandFolder, prepareCommandLaunch, runPooledToolProcess } from '#cli/engine/run/tool-runs/launch.ts';

import {
    addCommandLine,
    buildCheckResult,
    clearOutsideLinkExit,
    parseCommandFindings,
} from '#cli/engine/run/tool-runs/output.ts';

async function runCommands(
    planned: PlannedCheck,
    {
        session,
        verbose,
        tool,
        launch,
        base,
    }: {
        session: CheckSession;
        verbose: boolean | undefined;
        tool: Tool;
        launch: CommandLaunch;
        base: CheckResult;
    },
): Promise<CheckResult> {
    const { check } = planned;
    const { cwd, env, commandArguments } = launch;
    const state: CommandRun = { root: launch.root, cwd, findings: [], failed: false };
    let start: number | undefined;
    for (const commandLine of launch.commandLines) {
        const ran = await runPooledToolProcess(session, commandLine.commandArguments, { cwd, env, name: tool.name });
        start ??= ran.start;
        if (ran.failure !== undefined)
            return {
                ...base,
                ...ran.failure,
                ...measureSpan(start),
                command: commandArguments,
                findings: state.findings,
            };
        const result = clearOutsideLinkExit(check, ran.result, state.root);
        const parsed = parseCommandFindings(planned, result, { cwd, root: state.root }, { verbose });
        if (parsed.findings === undefined)
            return {
                ...base,
                status: 'error',
                ...measureSpan(start),
                note: parsed.note,
                command: commandArguments,
                findings: state.findings,
            };
        addCommandLine(planned, tool, { commandLine, result, findings: parsed.findings }, state);
    }
    return buildCheckResult(planned, { base, state, commandArguments, start });
}

export function buildMissingFileStop(path: string): CheckStop {
    return new CheckStop(
        'error',
        MISSING_GENERATED_FILE_MESSAGE.replace('<path>', () => path),
    );
}

/**
Build the stop of a code check from the failure of a tool that it launched or of a command check that it ran: missing
when the tool is missing, and an error for any other failure.
*/
export function buildFailureStop({ status, note = '' }: Pick<CheckResult, 'status' | 'note'>): CheckStop {
    return new CheckStop(status === 'missing' ? 'missing' : 'error', note);
}

/**
Run the command of a check. A caller that runs it in a copy of its own passes the root of the copy, and the result then
names the paths of the working tree. A caller that runs it on part of the files, or in another folder, passes those
files or that folder.
*/
export async function runCommandCheck(
    session: CheckSession,
    planned: PlannedCheck,
    options: CommandCheckOptions = {},
): Promise<CheckResult> {
    const selected = options.files === undefined ? planned : { ...planned, files: options.files };
    const { tool } = selected;
    const command = selectCheckCommand(selected, options);
    // The plan gives a tool to each check with a command, and a check without one passes the command it builds.
    if (tool === undefined || command === undefined)
        throw new Error(`${planned.check.id} runs a command, but it has no command or no tool.`);
    const base = buildBaseResult(selected, session);
    const { root, cwd } = options;
    const setup = await prepareCommandLaunch(session, selected, { tool, command, root, cwd });
    if ('status' in setup) return { ...base, ...setup };
    using launch = setup;
    const result = await runCommands(selected, { session, verbose: options.verbose, tool, launch, base });
    return restoreCommandPaths(result, launch.root, session.root);
}

export async function lookUpCommandTools(
    session: CheckSession,
    checks: PlannedCheck[],
    codes: ReadonlyMap<PlannedCheck, CheckCode | undefined>,
): Promise<void> {
    await Promise.allSettled(
        checks.flatMap((planned) => {
            if (planned.tool === undefined || codes.get(planned)?.check !== undefined) return [];
            const cwd = selectCommandFolder(session.cache, session.root, planned);
            const names = listSecondaryTools(planned.scope, planned.check, selectCheckCommand(planned, {}));
            const tools = [planned.tool, ...names.map((name) => getSessionTool(session, name))];
            return tools.map((tool) => lookUpTool(session, tool, cwd));
        }),
    );
}

/**
Run each command batch and merge the findings, keeping earlier findings when a later run fails.
*/
export async function runCommandBatches(
    session: CheckSession,
    planned: PlannedCheck,
    batches: CommandBatch[],
): Promise<CheckResult> {
    let merged = buildBaseResult(planned, session);
    for (const { files, command } of batches) {
        merged = mergeCheckResults(merged, await runCommandCheck(session, planned, { files, command }));
        if (!RAN_STATUSES.has(merged.status)) break;
    }
    return merged;
}
