import { GspotError } from '#cli/system/errors.ts';
import { GIT_PROGRAM } from '#cli/config/system.ts';
import { decodeGitPaths } from '#cli/repository/git/output.ts';
import { buildGitEnvironment } from '#cli/repository/git/environment.ts';
import { spawnProcess, streamProcess, formatOutputTail } from '#cli/system/processes/run.ts';
import type { SpawnResult, StdoutReader, CancelableSpawnOptions } from '#cli/types/system.ts';

import {
    GIT_FLAG_ARGUMENTS,
    GIT_SETTING_ARGUMENTS,
    SET_HOOKS_PATH_ARGUMENTS,
    HOOKS_PATH_FAILURE_MESSAGE,
    UNSET_HOOKS_PATH_ARGUMENTS,
} from '#cli/config/repository/git.ts';

/**
Run one Git command and wait for it; the cancel signal in the options stops it. With a reader, Git streams its output
to the reader, and the result holds an empty stdout.
*/
export async function runGit(
    cwd: string,
    commandArguments: readonly string[],
    options: Omit<CancelableSpawnOptions, 'cwd' | 'timeoutSeconds'>,
    readStdout?: StdoutReader,
): Promise<SpawnResult> {
    const command = [GIT_PROGRAM, ...commandArguments];
    const selected = await buildGitEnvironment(cwd, command, { ...options.env });
    if ('failure' in selected) return selected.failure;
    const spawn = { ...options, env: selected.variables, cwd };
    return readStdout === undefined ? spawnProcess(command, spawn) : streamProcess(command, spawn, readStdout);
}

export async function runGitBytes(
    cwd: string,
    commandArguments: readonly string[],
    options: Omit<CancelableSpawnOptions, 'cwd' | 'timeoutSeconds'>,
): Promise<Omit<SpawnResult, 'stdout'> & { stdout: Uint8Array }> {
    const chunks: Buffer[] = [];
    const result = await runGit(cwd, commandArguments, options, async (output) => {
        for await (const chunk of output) chunks.push(chunk);
    });
    return { ...result, stdout: Buffer.concat(chunks) };
}

export async function readGitSetting(cwd: string, key: string): Promise<string | undefined> {
    const result = await runGit(cwd, [...GIT_SETTING_ARGUMENTS, key], {});
    if (result.code === 0) return result.stdout.slice(0, -1);
    if (result.code === 1 && result.stdout === '' && result.stderr === '') return undefined;
    throw buildGitError(GIT_SETTING_ARGUMENTS, result);
}

/**
Set core.hooksPath of the repository at `root`, or unset it when `path` is undefined.

@returns the Git command that wrote the setting.
*/
export async function writeHooksPath(
    root: string,
    path: string | undefined,
    cancelSignal?: AbortSignal,
): Promise<readonly string[]> {
    const commandArguments = path === undefined ? UNSET_HOOKS_PATH_ARGUMENTS : [...SET_HOOKS_PATH_ARGUMENTS, path];
    const result = await runGit(root, commandArguments, { cancelSignal });
    if (result.code !== 0) throw new GspotError('install', `${HOOKS_PATH_FAILURE_MESSAGE} ${result.stderr.trim()}`);
    return [GIT_PROGRAM, ...commandArguments];
}

/**
Read a Git setting that holds true or false. A key with no value reads as false.
*/
export async function readGitFlag(cwd: string, key: string): Promise<boolean> {
    const result = await runGit(cwd, [...GIT_FLAG_ARGUMENTS, key], {});
    if (result.code === 0) return result.stdout.trim() === 'true';
    if (result.code === 1) return false;
    throw buildGitError(GIT_FLAG_ARGUMENTS, result);
}

export async function readGitText(
    cwd: string,
    commandArguments: readonly string[],
    options: Omit<CancelableSpawnOptions, 'cwd' | 'timeoutSeconds'>,
): Promise<string> {
    const result = await runGit(cwd, commandArguments, options);
    if (result.code !== 0) throw buildGitError(commandArguments, result);
    return result.stdout;
}

export async function readGitLines(
    cwd: string,
    commandArguments: readonly string[],
    options: Omit<CancelableSpawnOptions, 'cwd' | 'timeoutSeconds'>,
): Promise<string[]> {
    const text = await readGitText(cwd, commandArguments, options);
    return text.split('\n').filter((line) => line !== '');
}

/**
Read the records of a null-separated Git listing. A record with invalid UTF-8 is left out, and `unreadablePaths` takes
its name when the caller passes that list.

@param commandArguments the arguments after git, which must include -z.
*/
export async function readGitPaths(
    cwd: string,
    commandArguments: readonly string[],
    options: Omit<CancelableSpawnOptions, 'cwd' | 'timeoutSeconds'>,
    unreadablePaths?: string[],
): Promise<string[]> {
    const result = await runGitBytes(cwd, commandArguments, options);
    if (result.code !== 0) throw buildGitError(commandArguments, result);
    return decodeGitPaths(result.stdout, unreadablePaths);
}

/**
The error ends with Git's reason, the last lines of its error output. The advice, when the caller gives one, stands on
the line before the reason.
*/
export function buildGitError(
    commandArguments: readonly string[],
    result: Pick<SpawnResult, 'code' | 'signal' | 'stderr'>,
    advice?: string,
): GspotError {
    const detail = formatOutputTail({ stdout: '', stderr: result.stderr }, '');
    const exitStatus = result.signal === undefined ? `exit ${String(result.code)}` : `stopped by ${result.signal}`;
    const reason = `Git ${commandArguments[0] ?? ''} failed (${exitStatus}): ${detail}`;
    return new GspotError('git', advice === undefined ? reason : `${advice}\n${reason}`);
}
