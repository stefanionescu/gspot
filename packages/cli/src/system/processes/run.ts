import { execa } from 'execa';
import { stripVTControlCharacters } from 'node:util';
import { setInterval, clearInterval } from 'node:timers';
import { trackProcessTree } from '#cli/system/processes/stop.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { join, dirname, resolve, delimiter, isAbsolute } from 'node:path';
import { findPathKey, buildSpawnEnvironment } from '#cli/system/environment.ts';
import { openSync, statSync, closeSync, readFileSync, createWriteStream } from 'node:fs';
import { findProgramCommand, listExecutableNames } from '#cli/system/processes/programs.ts';

import type {
    ProcessEnd,
    SpawnResult,
    SpawnOptions,
    StdoutReader,
    RunningProcess,
    SpawnCompletion,
    ProcessTreeState,
    ProcessTreeControl,
    CancelableSpawnOptions,
} from '#cli/types/system.ts';
import {
    UNSTOPPED,
    TAIL_LINES,
    FAILED_CODE,
    MISSING_CODE,
    OUTPUT_LIMIT,
    PATH_SEPARATORS,
    STACK_FRAME_LINE,
    UNSTARTED_COMPLETION,
    EMPTY_COMMAND_MESSAGE,
    OVER_LIMIT_COMPLETION,
    CANCELED_START_MESSAGE,
    OUTPUT_POLL_MILLISECONDS,
} from '#cli/config/system.ts';

function buildExecaOptions(options: SpawnOptions, executable: string) {
    const env: Record<string, string | undefined> = { ...buildSpawnEnvironment(options.env), PWD: options.cwd };
    const path = findPathKey(env);
    if (path !== undefined && isAbsolute(executable))
        env[path] = [dirname(executable), env[path]].filter((value) => value !== '').join(delimiter);
    return {
        cwd: options.cwd,
        env,
        extendEnv: false,
        ...(options.stdin !== undefined && { input: options.stdin }),
        stdin: options.stdin === undefined ? ('ignore' as const) : ('pipe' as const),
        encoding: 'utf8' as const,
        buffer: true,
        stripFinalNewline: false,
        reject: false,
        maxBuffer: OUTPUT_LIMIT,
        detached: process.platform !== 'win32',
    };
}

function isExecutableFilePresent(executable: string, cwd: string): boolean {
    // A bare command name has no path to test, so the program lookup decides.
    if (!PATH_SEPARATORS.test(executable)) return true;
    return listExecutableNames(resolve(cwd, executable)).some(
        (path) => statSync(path, { throwIfNoEntry: false }) !== undefined,
    );
}

function selectProcessEnd(stop: ProcessTreeState, completion: { isMissing: boolean; isErrored: boolean }): ProcessEnd {
    if (stop.canceled) return 'canceled';
    if (stop.timedOut) return 'timed-out';
    if (completion.isMissing) return 'missing';
    return completion.isErrored ? 'failed' : 'exited';
}

function buildSpawnResult(result: SpawnCompletion, started: number, stop: ProcessTreeState): SpawnResult {
    const isMissing = result.code === 'ENOENT';
    const isUnfinishedResult = [
        result.exitCode === undefined,
        result.code !== undefined,
        result.cause !== undefined,
    ].includes(true);
    const isErrored = result.failed && isUnfinishedResult;
    const code = isMissing ? MISSING_CODE : (result.exitCode ?? FAILED_CODE);
    const messages: Array<string | undefined> = [result.stderr];
    if (isUnfinishedResult) messages.push(result.shortMessage);
    return {
        code: isErrored && code === 0 ? FAILED_CODE : code,
        signal: result.signal,
        stdout: result.stdout ?? '',
        stderr: messages.filter(Boolean).join('\n'),
        end: selectProcessEnd(stop, { isMissing, isErrored }),
        duration: Math.round(performance.now() - started),
    };
}

async function finishProcess(
    child: PromiseLike<SpawnCompletion>,
    supervision: ProcessTreeControl,
    started: number,
    completion: PromiseLike<SpawnCompletion>,
): Promise<SpawnResult> {
    let processFailure: unknown;
    try {
        const result = await completion;
        if (result.failed) processFailure = new Error(result.shortMessage);
        return buildSpawnResult(result, started, supervision.state);
    } catch (error) {
        processFailure = error;
        supervision.stop();
        const result = await child;
        if (result.code === 'ENOENT') return buildSpawnResult(result, started, supervision.state);
        throw error;
    } finally {
        await supervision.release(processFailure);
    }
}

async function readProcessOutput(
    child: RunningProcess,
    options: CancelableSpawnOptions,
    readStdout: StdoutReader,
): Promise<SpawnCompletion> {
    await readStdout({
        async *[Symbol.asyncIterator]() {
            yield* child.stdout;
            options.cancelSignal?.throwIfAborted();
        },
    });
    return child;
}

function findMissingExecutable(
    command: readonly string[],
    program: readonly string[] | undefined,
    options: SpawnOptions,
    started: number,
): SpawnResult | undefined {
    const executable = command[0];
    if (executable === undefined) throw new Error(EMPTY_COMMAND_MESSAGE);
    if (program !== undefined && isExecutableFilePresent(executable, options.cwd)) return undefined;
    return buildSpawnResult(
        {
            ...UNSTARTED_COMPLETION,
            code: 'ENOENT',
            shortMessage: `Executable not found: ${executable}`,
        },
        started,
        UNSTOPPED,
    );
}

function findUnstartedProcess(
    command: readonly string[],
    program: readonly string[] | undefined,
    options: CancelableSpawnOptions,
    started: number,
): SpawnResult | undefined {
    const missing = findMissingExecutable(command, program, options, started);
    if (missing !== undefined || options.cancelSignal?.aborted !== true) return missing;
    return buildSpawnResult(
        { ...UNSTARTED_COMPLETION, code: undefined, shortMessage: CANCELED_START_MESSAGE },
        started,
        { ...UNSTOPPED, canceled: true },
    );
}

function buildExecaCommand(command: readonly string[], program: readonly string[] | undefined, options: SpawnOptions) {
    const [executable, ...commandArguments] = program as readonly [string, ...string[]];
    return { executable, commandArguments, base: buildExecaOptions(options, command[0] as string) };
}

/**
Wait for a process whose output goes to two files, and read them. A process that passes the output limit stops and
fails, as it does when gspot buffers a pipe.
*/
async function readOutputFiles(
    child: PromiseLike<SpawnCompletion>,
    supervision: ProcessTreeControl,
    paths: readonly [string, string],
): Promise<SpawnCompletion> {
    const isOverLimit = () => paths.some((path) => statSync(path).size > OUTPUT_LIMIT);
    const timer = setInterval(() => {
        if (isOverLimit()) supervision.stop();
    }, OUTPUT_POLL_MILLISECONDS);
    try {
        const result = await child;
        if (isOverLimit()) return { ...result, ...OVER_LIMIT_COMPLETION };
        const [stdout, stderr] = paths.map((path) => readFileSync(path, 'utf8')) as [string, string];
        return { ...result, stdout, stderr };
    } finally {
        clearInterval(timer);
    }
}

/**
Spawn a command and return its whole output. The command writes to two files, not to pipes, because Node.js and Bun
drop the output that a pipe has not yet taken when a program calls `process.exit`.
*/
export async function spawnProcess(command: readonly string[], options: CancelableSpawnOptions): Promise<SpawnResult> {
    const started = performance.now();
    const program = findProgramCommand(command, options.env);
    const unstarted = findUnstartedProcess(command, program, options, started);
    if (unstarted !== undefined) return unstarted;
    using folder = createTemporaryFolder();
    const paths = [join(folder.path, 'stdout'), join(folder.path, 'stderr')] as const;
    // Not append mode: a handle that may only append is not writable to an MSYS program, such as the `sh` and `bash`
    // of Git for Windows, and its output is lost.
    const descriptors = paths.map((path) => openSync(path, 'w'));
    try {
        let child;
        try {
            // The child takes the descriptor of each stream, so it writes to the file itself.
            const [stdout, stderr] = descriptors.map((fd) => createWriteStream('', { fd, autoClose: false }));
            const { executable, commandArguments, base } = buildExecaCommand(command, program, options);
            child = execa(executable, commandArguments, { ...base, stdout, stderr });
        } catch (error) {
            // Under Bun, execa throws for a file that the system cannot execute, such as an empty one, where Node.js
            // returns the failure.
            return buildSpawnResult(
                {
                    ...UNSTARTED_COMPLETION,
                    code: undefined,
                    shortMessage: `The program cannot start: ${String(error)}`,
                },
                started,
                UNSTOPPED,
            );
        }
        const supervision = trackProcessTree(child, options);
        return await finishProcess(child, supervision, started, readOutputFiles(child, supervision, paths));
    } finally {
        for (const descriptor of descriptors) closeSync(descriptor);
    }
}

export async function streamProcess(
    command: readonly string[],
    options: CancelableSpawnOptions,
    readStdout: StdoutReader,
): Promise<SpawnResult> {
    const started = performance.now();
    const program = findProgramCommand(command, options.env);
    const unstarted = findUnstartedProcess(command, program, options, started);
    if (unstarted !== undefined) return unstarted;
    const { executable, commandArguments, base } = buildExecaCommand(command, program, options);
    const child = execa(executable, commandArguments, {
        ...base,
        stdout: 'pipe',
        stderr: 'pipe',
        buffer: { stdout: false },
    });
    const supervision = trackProcessTree(child, options);
    return finishProcess(child, supervision, started, readProcessOutput(child, options, readStdout));
}

/**
Format how a process ended: its exit code, or the signal that stopped it.
*/
export function formatExit(result: Pick<SpawnResult, 'code' | 'signal'>): string {
    return result.signal === undefined ? `exit ${String(result.code)}` : `stopped by ${result.signal}`;
}

/**
Keep the last lines of each stream of a process, stderr first, without color codes, and without stack frames unless
the run is verbose.
*/
export function formatOutputTail(
    result: Pick<SpawnResult, 'stdout' | 'stderr'>,
    emptyOutputText: string,
    options: { verbose?: boolean | undefined } = {},
): string {
    const output = [result.stderr, result.stdout]
        .map((stream) =>
            stripVTControlCharacters(stream)
                .split('\n')
                .filter((line) => options.verbose === true || !STACK_FRAME_LINE.test(line))
                .join('\n')
                .trim()
                .split('\n')
                .slice(-TAIL_LINES)
                .join('\n'),
        )
        .filter((stream) => stream !== '');
    return output.length === 0 ? emptyOutputText : output.join('\n');
}
