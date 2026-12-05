import { join } from 'node:path';
import { stat, chmod } from 'node:fs/promises';
import { EXECUTABLE_BITS } from '#cli/config/system.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { spawnBlockingCommand } from '#tests/setup/system/processes.ts';
import { GIT_HEAD_ARGUMENTS } from '#cli/config/repository/revisions.ts';

/**
Write the content of the file `source` into the index under `path`, once at each stage, through
`git update-index --index-info`, which also unquotes a path in the form that Git quotes.
*/
function writeIndexEntries(cwd: string, source: string, path: string, stages: readonly number[]): void {
    const hash = runGitStep(cwd, ['hash-object', '-w', source]);
    const stdin = stages.map((stage) => `100644 ${hash} ${String(stage)}\t${path}\n`).join('');
    const result = spawnBlockingCommand(['git', 'update-index', '--index-info'], { cwd, stdin });
    if (result.code !== 0) throw new Error(`Git update-index --index-info failed: ${result.stderr}`);
}

export function runGitStep(
    cwd: string,
    commandArguments: readonly string[],
    environment: Record<string, string> = {},
): string {
    const result = spawnBlockingCommand(['git', ...commandArguments], { cwd, env: environment });
    if (result.code !== 0)
        throw new Error(`Git ${commandArguments.join(' ')} failed: ${result.stderr}${result.stdout}`);
    return result.stdout.trim();
}

/**
Read the commit that `HEAD` names, or `undefined` when `HEAD` names a branch with no commit, for which Git exits with
code 1.
*/
export function readHeadCommit(cwd: string): string | undefined {
    const result = spawnBlockingCommand(['git', ...GIT_HEAD_ARGUMENTS], { cwd, env: {} });
    if (result.code === 0) return result.stdout.trim();
    if (result.code !== 1) throw new Error(`Git ${GIT_HEAD_ARGUMENTS.join(' ')} failed: ${result.stderr}`);
    return undefined;
}

export function commitAll(cwd: string, message = 'init'): string {
    runGitStep(cwd, ['add', '-A']);
    runGitStep(cwd, ['commit', '-qm', message]);
    return readHeadCommit(cwd)!;
}

/**
Put a file into the index at stages 1, 2, and 3, the way an unresolved merge leaves it.
*/
export function stageUnmergedFile(cwd: string, path: string): void {
    writeIndexEntries(cwd, path, path, [1, 2, 3]);
}

/**
Stage the content of the file `source` under a name in the form that Git quotes, such as `"\377.ts"`. Git unquotes the
name in the index alone, so a test can stage a name that is not UTF-8, which macOS and Windows refuse on disk.
*/
export function stageQuotedPath(cwd: string, source: string, quotedPath: string): void {
    writeIndexEntries(cwd, source, quotedPath, [0]);
}

/**
Make a test file executable: set its file mode, and on Windows, whose file systems keep no mode bits, set the mode in
the Git index too.
*/
export async function markExecutable(cwd: string, path: string): Promise<void> {
    const absolute = join(cwd, path);
    const attributes = await stat(absolute);
    await chmod(absolute, attributes.mode | EXECUTABLE_BITS);
    if (!isWindows) return;
    runGitStep(cwd, ['add', '--', path]);
    runGitStep(cwd, ['update-index', '--chmod=+x', '--', path]);
}
