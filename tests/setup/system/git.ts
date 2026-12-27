import { join } from 'node:path';
import { stat, chmod } from 'node:fs/promises';
import { EXECUTABLE_BITS } from '#cli/config/system.ts';
import { isWindows } from '#tests/setup/system/platform.ts';
import { GIT_LINE_END } from '#tests/config/setup/programs.ts';
import { spawnBlockingCommand } from '#tests/setup/system/processes.ts';
import { GIT_HEAD_ARGUMENTS } from '#cli/config/repository/revisions.ts';

/**
Write the content of the file `source` into the index under `path`, once at each stage, through
`git update-index --index-info`, which also unquotes a path in the form that Git quotes.
*/
export function writeIndexEntries(cwd: string, source: string, path: string, stages: readonly number[]): void {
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
    return result.stdout.replace(GIT_LINE_END, '');
}

/**
An unresolved HEAD can also be a broken reference. Only a symbolic branch with no ref counts as unborn.
*/
export function readHeadCommit(cwd: string): string | undefined {
    const result = spawnBlockingCommand(['git', ...GIT_HEAD_ARGUMENTS], { cwd, env: {} });
    if (result.code === 0) return result.stdout.replace(GIT_LINE_END, '');
    if (result.code !== 1) throw new Error(`Git ${GIT_HEAD_ARGUMENTS.join(' ')} failed: ${result.stderr}`);
    const branch = runGitStep(cwd, ['symbolic-ref', 'HEAD']);
    const reference = spawnBlockingCommand(['git', 'show-ref', '--verify', '--quiet', branch], { cwd });
    if (reference.code !== 1) throw new Error(`Cannot resolve HEAD at ${branch}: ${reference.stderr}`);
    return undefined;
}

export function commitAll(cwd: string, message = 'init'): string {
    runGitStep(cwd, ['add', '-A']);
    runGitStep(cwd, ['commit', '-qm', message]);
    return readHeadCommit(cwd)!;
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
