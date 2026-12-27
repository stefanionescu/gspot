import type { Tool, Check } from '#cli/types/manifests.ts';
import { countCheckedFiles } from '#cli/engine/plan/files.ts';
import { parseGroupedRun } from '#cli/engine/outputs/formats.ts';
import { RAN_STATUSES, PASSED_RESULT } from '#cli/config/engine.ts';
import { measureSpan, mergeCheckResults, restoreCommandPaths } from '#cli/engine/results.ts';
import { prepareCommandLaunch, runPooledToolProcess } from '#cli/engine/run/tool-runs/launch.ts';
import { addCommandLine, buildCheckResult, parseCommandFindings } from '#cli/engine/run/tool-runs/output.ts';

import type {
    CommandRun,
    CheckResult,
    PlannedCheck,
    CheckSession,
    CommandBatch,
    CommandLaunch,
    CommandCheckOptions,
} from '#cli/types/engine.ts';

async function runCheckCommands(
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
    const { cwd, env, command } = launch;
    const state: CommandRun = { root: launch.root, cwd, findings: [], failed: false };
    let start: number | undefined;
    for (const commandLine of launch.commandLines) {
        const ran = await runPooledToolProcess(session, commandLine.command, { cwd, env, name: tool.name });
        start ??= ran.start;
        if (ran.failure !== undefined)
            return {
                ...base,
                ...ran.failure,
                ...measureSpan(start),
                command,
                findings: state.findings,
            };
        const folders = { cwd, root: state.root };
        const { result, findings } =
            check.output.format === 'grouped'
                ? parseGroupedRun(check, ran.result, folders)
                : { result: ran.result, findings: undefined };
        const parsed = parseCommandFindings(planned, result, folders, { verbose, findings });
        if (parsed.findings === undefined)
            return {
                ...base,
                status: 'error',
                ...measureSpan(start),
                note: parsed.note,
                command,
                findings: state.findings,
            };
        addCommandLine(planned, tool, { commandLine, result, findings: parsed.findings }, state);
    }
    return buildCheckResult(planned, { base, state, command, start });
}

/**
Pass the manifest check for the original command or the planned check for the command after coverage selection.
*/
export function getRequiredCommand(source: Check | PlannedCheck): string[] {
    if (source.command !== undefined) return source.command;
    const check = 'check' in source ? source.check : source;
    throw new Error(`${check.id} has check code but no command.`);
}

/**
Run the command of a check. A caller that runs it in a copy of its own passes the root of the copy, and the result then
names the paths under the root of the session.
*/
export async function runCommandCheck(
    session: CheckSession,
    planned: PlannedCheck,
    options: CommandCheckOptions = {},
): Promise<CheckResult> {
    const selected = options.files === undefined ? planned : { ...planned, files: options.files };
    const { tool } = selected;
    const command = options.command ?? selected.command;
    // The plan gives a tool to each check with a command, and a check without one passes the command it builds.
    if (tool === undefined || command === undefined)
        throw new Error(`${planned.check.id} runs a command, but it has no command or no tool.`);
    const base: CheckResult = {
        check: selected.check.id,
        scope: selected.scope.path,
        ...PASSED_RESULT,
        fileCount: countCheckedFiles(selected),
    };
    const { root, cwd } = options;
    const setup = await prepareCommandLaunch(session, selected, { tool, command, root, cwd });
    if ('status' in setup) return { ...base, ...setup };
    using launch = setup;
    const result = await runCheckCommands(selected, { session, verbose: options.verbose, tool, launch, base });
    return restoreCommandPaths(result, launch.root, session.root);
}

/**
Run each command batch and merge the findings, keeping earlier findings when a later run fails.
*/
export async function runCommandBatches(
    session: CheckSession,
    planned: PlannedCheck,
    batches: CommandBatch[],
): Promise<CheckResult> {
    let merged: CheckResult = {
        check: planned.check.id,
        scope: planned.scope.path,
        ...PASSED_RESULT,
        fileCount: countCheckedFiles(planned),
    };
    for (const { files, command } of batches) {
        merged = mergeCheckResults(merged, await runCommandCheck(session, planned, { files, command }));
        if (!RAN_STATUSES.has(merged.status)) break;
    }
    return merged;
}
