import { runTool } from '#cli/tools/run.ts';
import { CheckStop } from '#cli/system/errors.ts';
import { isInFolder } from '#cli/system/paths.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { createCopy } from '#cli/engine/copies/files.ts';
import { environment } from '#cli/system/environment.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { getTool, findTool } from '#cli/manifests/tools.ts';
import { limitProcess } from '#cli/engine/run/tool-runs/pool.ts';
import type { RunCache, SpawnResult } from '#cli/types/system.ts';
import { RAISE_TIMEOUT_MESSAGE } from '#cli/config/tools/programs.ts';
import { readToolCommandPrefix } from '#cli/tools/programs/packages.ts';
import { buildCommandLines } from '#cli/engine/run/tool-runs/batches.ts';
import { formatToolOutput } from '#cli/engine/run/tool-runs/failures.ts';
import type { ProcessFailure, ToolRunOptions } from '#cli/types/tools.ts';
import { sep, join, dirname, basename, relative, delimiter } from 'node:path';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import { listCopyFiles, listCommandConfigs } from '#cli/engine/run/tool-runs/configs.ts';
import { readToolInspection, buildToolAvailability } from '#cli/tools/programs/inspect.ts';
import { listCopyPythonArguments, buildCopyPythonEnvironment } from '#cli/tools/python-environment.ts';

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
import type {
    PlannedCheck,
    CheckSession,
    CommandSetup,
    CommandLaunch,
    Substitutions,
    ToolProcessResult,
    CommandCheckOptions,
} from '#cli/types/engine.ts';

function buildCommandSubstitutions(
    session: Pick<CheckSession, 'selection'>,
    root: string,
    planned: PlannedCheck,
    cwd: string,
): Substitutions {
    const substitutions: Substitutions = {
        files: planned.files
            .map((file) => {
                const relativePath = relative(cwd, join(root, file.path));
                return sep === '/' ? relativePath : relativePath.split(sep).join('/');
            })
            .map((path) => (path.startsWith('-') ? `./${path}` : path)),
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
    const fileSystem = openFileSystem(root);
    const source = root === session.root ? session.cache : root;
    const missing = listCommandConfigs(session, planned, command).find((path) => {
        if (isInFolder(path, GSPOT_FOLDER)) return fileSystem.read(path) === undefined;
        const bytes = readOptionalBytes(source, path, path);
        if (bytes === undefined) return true;
        decodeCachedText(source, bytes, path);
        return false;
    });
    return missing === undefined
        ? undefined
        : {
              status: 'error',
              note: new CheckStop(
                  'error',
                  MISSING_GENERATED_FILE_MESSAGE.replace('<path>', () => missing),
              ).message,
          };
}

function findExitFailure(
    result: SpawnResult,
    { name, exitCodes }: { name: string; exitCodes: readonly number[] | undefined },
): ProcessFailure | undefined {
    if (result.code === 0 || exitCodes === undefined || exitCodes.includes(result.code)) return undefined;
    const exitText = result.signal === undefined ? `exit ${String(result.code)}` : `stopped by ${result.signal}`;
    return { status: 'error', note: `${basename(name)} failed (${exitText}): ${formatToolOutput(result)}` };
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
        return { status: 'missing', note: `gspot cannot start ${name}: ${result.stderr.trim()}`, missing: 'tool' };
    if (result.end === 'failed') return { status: 'error', note: `${name} failed to run: ${result.stderr.trim()}` };
    return findExitFailure(result, { name, exitCodes });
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
        ...readToolCommandPrefix(session.workTree, tool, toolPath),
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
        planned.check.run_in_copy === true && expansion.root === session.root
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
Build the placeholder values and the environment of a command of a check in a root.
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
            ? buildCopyPythonEnvironment({ root, workTree: session.workTree }, scope.path)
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
    const availability = buildToolAvailability(tool, await readToolInspection(session, tool, cwd), session.toolCache);
    if ('status' in availability) return availability;
    const folders: string[] = [];
    for (const name of secondaryTools) {
        // The tool configurations of the session hold the pins that the tool project installs.
        const secondaryTool =
            findTool(session.toolConfigurations, name) ?? getTool(readConfigurations().values(), name);
        const secondary = buildToolAvailability(
            secondaryTool,
            await readToolInspection(session, secondaryTool, cwd),
            session.toolCache,
        );
        if ('status' in secondary) return secondary;
        folders.push(dirname(secondary.path));
    }
    return { path: availability.path, folders };
}

export function addToolFolders(variables: Record<string, string>, folders: readonly string[]): Record<string, string> {
    if (folders.length === 0) return variables;
    const pathKey =
        Object.keys(variables).find((name) => (process.platform === 'win32' ? name.toUpperCase() : name) === 'PATH') ??
        'PATH';
    return { ...variables, [pathKey]: [...folders, variables[pathKey] ?? environment['PATH'] ?? ''].join(delimiter) };
}

/**
Prepare the command of a check or a fixer. Disposing the launch removes the copy of a check that runs in one. A missing
config or tool gives its failure instead.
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
        secondaryTools: planned.secondaryTools,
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
Run a tool process in the process pool, so that command checks, fixers, and code checks together start no more processes
at once than the pool allows, and classify a failure. With exit codes, any other nonzero exit code is a failure too. The
result holds the time when the process started.
*/
export function runPooledToolProcess(
    session: CheckSession,
    commandArguments: string[],
    options: Pick<ToolRunOptions, 'cwd' | 'env' | 'stdin'> & { name: string; exitCodes?: readonly number[] },
): Promise<ToolProcessResult & { start: number }> {
    const { name, exitCodes, ...spawnOptions } = options;
    const timeoutSeconds = session.settings.tool_timeout_seconds;
    return limitProcess(async () => {
        const start = performance.now();
        const { cancelSignal } = session;
        const result = await runTool(commandArguments, { ...spawnOptions, cancelSignal, timeoutSeconds });
        return { result, failure: findProcessFailure(result, { name, timeoutSeconds, exitCodes }), start };
    });
}
