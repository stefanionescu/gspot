import type { Tool } from '#cli/types/manifests.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { getTool, findTool } from '#cli/manifests/tools.ts';
import { listCheckedFiles } from '#cli/engine/plan/files.ts';
import { parseGroupedRun } from '#cli/engine/outputs/formats.ts';
import { RAN_STATUSES, PASSED_RESULT } from '#cli/config/engine.ts';
import { readToolInspection } from '#cli/tools/programs/inspect.ts';
import { measureSpan, mergeCheckResults, restoreCommandPaths } from '#cli/engine/results.ts';
import { addCommandLine, buildCheckResult, parseCommandFindings } from '#cli/engine/run/tool-runs/output.ts';
import { selectCommandFolder, prepareCommandLaunch, runPooledToolProcess } from '#cli/engine/run/tool-runs/launch.ts';

import type {
    CheckCode,
    CommandRun,
    CheckResult,
    PlannedCheck,
    CheckSession,
    CommandBatch,
    CommandLaunch,
    CommandCheckOptions,
} from '#cli/types/engine.ts';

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
        const paths = { cwd, root: state.root };
        const { result, findings } =
            check.output.format === 'grouped'
                ? parseGroupedRun(check, ran.result, paths)
                : { result: ran.result, findings: undefined };
        const parsed = parseCommandFindings(planned, result, paths, { verbose, findings });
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
        fileCount: listCheckedFiles(selected).length,
    };
    const { root, cwd } = options;
    const setup = await prepareCommandLaunch(session, selected, { tool, command, root, cwd });
    if ('status' in setup) return { ...base, ...setup };
    using launch = setup;
    const result = await runCommands(selected, { session, verbose: options.verbose, tool, launch, base });
    return restoreCommandPaths(result, launch.root, session.root);
}

export async function prepareToolInspections(
    session: CheckSession,
    checks: PlannedCheck[],
    codes: ReadonlyMap<string, CheckCode | undefined>,
): Promise<void> {
    await Promise.allSettled(
        checks.flatMap((planned) => {
            if (planned.tool === undefined || codes.get(planned.check.id)?.check !== undefined) return [];
            const cwd = selectCommandFolder(session.cache, session.root, planned);
            // The tool configurations of the session hold the pins that the tool project installs.
            const tools = [
                planned.tool,
                ...planned.secondaryTools.map(
                    (name) =>
                        findTool(session.toolConfigurations, name) ?? getTool(readConfigurations().values(), name),
                ),
            ];
            return tools.map((tool) => readToolInspection(session, tool, cwd));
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
    let merged: CheckResult = {
        check: planned.check.id,
        scope: planned.scope.path,
        ...PASSED_RESULT,
        fileCount: listCheckedFiles(planned).length,
    };
    for (const { files, command } of batches) {
        merged = mergeCheckResults(merged, await runCommandCheck(session, planned, { files, command }));
        if (!RAN_STATUSES.has(merged.status)) break;
    }
    return merged;
}
