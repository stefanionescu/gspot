import { runTool } from '#cli/tools/run.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { findText } from '#cli/system/files/reads.ts';
import { getSessionTool } from '#cli/manifests/read.ts';
import { createCopy } from '#cli/engine/copies/files.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import { findToolPath } from '#cli/tools/programs/inspect.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { listSecondaryTools } from '#cli/engine/plan/tools.ts';
import { isGspotPath } from '#cli/repository/files/ownership.ts';
import type { RunCache, SpawnResult } from '#cli/types/system.ts';
import { RAISE_TIMEOUT_MESSAGE } from '#cli/config/tools/programs.ts';
import { readToolCommandPrefix } from '#cli/tools/programs/packages.ts';
import { join, dirname, basename, relative, delimiter } from 'node:path';
import type { ProcessFailure, ToolRunOptions } from '#cli/types/tools.ts';
import type { CheckSession, CommandLaunch } from '#cli/types/engine/run.ts';
import { findPathKey, readEnvironmentVariable } from '#cli/system/environment.ts';
import { listCopyFiles, listCommandConfigs } from '#cli/engine/run/tool-runs/configs.ts';
import { buildCommandLines, buildDashSafePath } from '#cli/engine/run/tool-runs/batches.ts';
import { formatToolOutput, formatCommandFailure } from '#cli/engine/run/tool-runs/failures.ts';
import { listCopyPythonArguments, buildCopyPythonEnvironment } from '#cli/tools/python-environment.ts';

import type {
    CommandSetup,
    Substitutions,
    ToolProcessResult,
    CommandCheckOptions,
} from '#cli/types/engine/tool-runs.ts';
import {
    FILES_PLACEHOLDER,
    CANCELED_CHECK_NOTE,
    PROCESS_KILLED_LINE,
    MISSING_GENERATED_FILE_MESSAGE,
} from '#cli/config/engine.ts';
import {
    expandCommand,
    isPackageFolderRun,
    replacePlaceholders,
    buildFileCommandLines,
} from '#cli/engine/run/tool-runs/placeholders.ts';

function buildCommandSubstitutions(
    session: Pick<CheckSession, 'selection'>,
    root: string,
    planned: PlannedCheck,
    cwd: string,
): Substitutions {
    const substitutions: Substitutions = {
        files: planned.files
            .map((file) => convertToPosixPath(relative(cwd, join(root, file.path))))
            .map((path) => buildDashSafePath(path)),
        scopePath: planned.scope.path,
        root,
    };
    const messageFile = session.selection?.messageFile;
    if (messageFile !== undefined) substitutions.messageFile = messageFile;
    return substitutions;
}

function findMissingConfig(
    session: CheckSession,
    planned: PlannedCheck,
    { command, root }: { command: string[]; root: string },
): ProcessFailure | undefined {
    const files = openFiles(root);
    const missing = listCommandConfigs(session, planned, command).find(
        (path) => (isGspotPath(path) ? files.read(path) : findText(session.cache, path)) === undefined,
    );
    return missing === undefined
        ? undefined
        : { status: 'error', note: MISSING_GENERATED_FILE_MESSAGE.replace('<path>', () => missing) };
}

function findProcessFailure(
    result: SpawnResult,
    {
        name,
        timeoutSeconds,
        exitCodes,
    }: { name: string; timeoutSeconds: number; exitCodes: readonly number[] | undefined },
): ProcessFailure | undefined {
    if (result.end === 'canceled') return { status: 'canceled', note: CANCELED_CHECK_NOTE };
    if (result.end === 'timed-out')
        return {
            status: 'error',
            note: [
                `${name} ran longer than tool_timeout_seconds (${String(timeoutSeconds)}s), so gspot stopped it. ${RAISE_TIMEOUT_MESSAGE}`,
                ...formatToolOutput(result, '').split('\n'),
            ]
                .filter((line) => line !== '' && !PROCESS_KILLED_LINE.test(line))
                .join('\n'),
        };
    if (result.end === 'missing')
        return { status: 'missing', note: `gspot could not start ${name}: ${result.stderr.trim()}` };
    if (result.end === 'failed') return { status: 'error', note: `${name} could not run: ${result.stderr.trim()}` };
    if (exitCodes !== undefined && result.code !== 0 && !exitCodes.includes(result.code))
        return { status: 'error', note: formatCommandFailure(basename(name), result) };
    return undefined;
}

function buildCommandLaunch(
    planned: PlannedCheck,
    expansion: {
        session: CheckSession;
        command: string[];
        root: string;
        cwd?: string | undefined;
        tool: Tool;
        toolPath: string;
    },
): CommandLaunch {
    const { session, root, tool, toolPath } = expansion;
    const cwd = expansion.cwd ?? selectCommandFolder(session.cache, root, planned);
    const { files, substitutions, env } = buildCommandSetup(session, planned, { root, cwd });
    const command = [
        ...readToolCommandPrefix(session.toolsRoot, tool, toolPath),
        ...expansion.command.slice(1),
        ...listCopyPythonArguments(tool, env),
    ];
    const commandArguments = expandCommand(session, planned, command, substitutions);
    const commandLines = command.some((argument) => FILES_PLACEHOLDER.test(argument))
        ? buildCommandLines(planned, { session, command, substitutions })
        : buildFileCommandLines(commandArguments, files);
    return {
        root,
        cwd,
        commandArguments: commandArguments.filter((argument) => typeof argument === 'string'),
        commandLines,
        env,
    };
}

/**
Make the copy of a check that runs in one, and build the launch of its command there, with the folders of the secondary
tools first on PATH. Disposing the launch removes the copy, and a launch that fails to build removes it at once.
*/
async function createCommandLaunch(
    session: CheckSession,
    planned: PlannedCheck,
    request: {
        command: string[];
        root: string;
        cwd: string | undefined;
        tool: Tool;
        toolPath: string;
        folders: string[];
    },
): Promise<CommandLaunch & Disposable> {
    const { folders, ...expansion } = request;
    const copy =
        planned.check.run_in_copy === true
            ? await createCopy(session, listCopyFiles(session, planned, expansion.command))
            : undefined;
    try {
        const launch = buildCommandLaunch(planned, { ...expansion, session, root: copy?.path ?? expansion.root });
        return {
            ...launch,
            env: addToolFolders(launch.env, folders),
            [Symbol.dispose]: () => copy?.[Symbol.dispose](),
        };
    } catch (error) {
        copy?.[Symbol.dispose]();
        throw error;
    }
}

export function selectCommandFolder(cache: RunCache, root: string, planned: PlannedCheck): string {
    const { check, scope } = planned;
    const isInScopeFolder =
        check.cwd === 'scope' || (check.runs === 'scope' && check.cwd !== 'root') || isPackageFolderRun(cache, planned);
    return isInScopeFolder ? join(root, scope.path) : root;
}

/**
Build what a command of a check reads in a root: the values of its placeholders, and the one environment of the launch,
which holds the check's variables with their placeholders filled and the Python environment that the check needs.
*/
export function buildCommandSetup(
    session: CheckSession,
    planned: PlannedCheck,
    { root, cwd }: { root: string; cwd: string },
): CommandSetup {
    const { scope } = planned;
    const substitutions = buildCommandSubstitutions(session, root, planned, cwd);
    const files = substitutions.files;
    const env =
        planned.check.env === undefined
            ? {}
            : Object.fromEntries(
                  Object.entries(planned.check.env).map(([name, value]) => [
                      name,
                      replacePlaceholders(session, planned, value, substitutions),
                  ]),
              );
    const python =
        planned.check.needs?.includes('python-environment') === true
            ? buildCopyPythonEnvironment({ root, toolsRoot: session.toolsRoot }, scope.path)
            : {};
    return { root, cwd, files, substitutions, env: { ...env, ...python } };
}

/**
Find a tool and the secondary tools of its check from the folder where its command runs. That one lookup both tests the
secondary tools and gives the folders that go on PATH, in the order that the check lists them. The first tool that is
missing or broken gives its failure.
*/
export async function findLaunchTools(
    session: CheckSession,
    { tool, secondaryTools, cwd }: { tool: Tool; secondaryTools: readonly string[]; cwd: string },
): Promise<ProcessFailure | { path: string; folders: string[] }> {
    const availability = await findToolPath(session, tool, cwd);
    if ('status' in availability) return availability;
    const folders: string[] = [];
    for (const name of secondaryTools) {
        const secondary = await findToolPath(session, getSessionTool(session, name), cwd);
        if ('status' in secondary) return secondary;
        folders.push(dirname(secondary.path));
    }
    return { path: availability.path, folders };
}

export function addToolFolders(
    environment: Record<string, string>,
    folders: readonly string[],
): Record<string, string> {
    if (folders.length === 0) return environment;
    const pathKey = findPathKey(environment) ?? 'PATH';
    return {
        ...environment,
        [pathKey]: [...folders, environment[pathKey] ?? readEnvironmentVariable('PATH') ?? ''].join(delimiter),
    };
}

/**
Prepare the command of a check or a fixer: test the generated configs that it names, find its tool and the secondary
tools, make the copy of a check that runs in one, and build its environment once, with the folders of the secondary
tools first on PATH. Disposing the launch removes its copy. A missing config or tool gives its failure instead.
*/
export async function prepareCommandLaunch(
    session: CheckSession,
    planned: PlannedCheck,
    request: Pick<CommandCheckOptions, 'root' | 'cwd'> & { tool: Tool; command: string[] },
): Promise<ProcessFailure | (CommandLaunch & Disposable)> {
    const { tool, command, cwd } = request;
    const root = request.root ?? session.root;
    const missing = findMissingConfig(session, planned, { command, root });
    if (missing !== undefined) return missing;
    const found = await findLaunchTools(session, {
        tool,
        secondaryTools: listSecondaryTools(planned.scope, planned.check, command),
        cwd: cwd ?? selectCommandFolder(session.cache, session.root, planned),
    });
    if ('status' in found) return found;
    return await createCommandLaunch(session, planned, {
        command,
        root,
        cwd,
        tool,
        toolPath: found.path,
        folders: found.folders,
    });
}

/**
Run a tool process in the process pool of the session, so that command checks, fixers, and code checks together start no
more processes at once than the pool allows, and classify a failure. With exit codes, any other nonzero exit code is a
failure too. The result holds the time when the process started.
*/
export function runPooledToolProcess(
    session: CheckSession,
    commandArguments: string[],
    options: Pick<ToolRunOptions, 'cwd' | 'env' | 'stdin'> & { name: string; exitCodes?: readonly number[] },
): Promise<ToolProcessResult & { start: number }> {
    const { name, exitCodes, ...spawnOptions } = options;
    const timeoutSeconds = session.settings.tool_timeout_seconds;
    return session.limitProcess(async () => {
        const start = performance.now();
        const { cancelSignal } = session;
        const result = await runTool(commandArguments, { ...spawnOptions, cancelSignal, timeoutSeconds });
        return { result, failure: findProcessFailure(result, { name, timeoutSeconds, exitCodes }), start };
    });
}
