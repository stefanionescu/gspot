import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { isWindows } from '#tests/setup/system/platform.ts';
import { stat, readFile, writeFile } from 'node:fs/promises';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { changeSandbox } from '#tests/setup/sandboxes/changes.ts';
import { runGitStep, readHeadCommit } from '#tests/setup/system/git.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { AUTHORED_TEXT, IGNORED_PATHS } from '#tests/config/setup/sandboxes.ts';

async function readState(root: string) {
    const path = join(root, 'main.sh');
    const { mode } = await stat(path);
    return {
        text: await readFile(path),
        mode,
        index: runGitStep(root, ['write-tree']),
        head: readHeadCommit(root),
        ignored: runGitStep(root, ['ls-files', '--others', '--ignored', '--exclude-standard', '-z']),
        status: runGitStep(root, ['status', '--porcelain', '-z']),
    };
}

test.each(IGNORED_PATHS.filter((name) => !isWindows || !name.includes('\n')))(
    'a failed sandbox change restores the worktree and index and removes ignored path %j',
    async (name) => {
        await using sandbox = await createGitSandbox({
            '.gitignore': '*.tmp\n',
            'gspot.toml': 'configurations = []\n',
            'main.sh': 'staged\n',
            'previous.tmp': AUTHORED_TEXT,
        });
        const root = sandbox.path;
        runGitStep(root, ['add', '-A']);
        await writeFile(join(root, 'main.sh'), AUTHORED_TEXT);
        const before = await readState(root);
        async function runSample() {
            await using _changed = await changeSandbox(
                { root },
                {
                    files: { [name]: AUTHORED_TEXT, 'main.sh': 'changed\n' },
                    executable: ['main.sh'],
                },
            );
            runGitStep(root, ['add', 'main.sh']);
            throw new Error('Interrupted sample.');
        }
        const error = await captureRejection(runSample());
        expect(error.message).toBe('Interrupted sample.');
        expect(await readState(root)).toStrictEqual(before);
    },
);
