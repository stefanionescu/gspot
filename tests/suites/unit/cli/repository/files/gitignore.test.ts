import { testdir } from 'testdirs';
import { realpathSync } from 'node:fs';
import { test, expect } from 'bun:test';
import type { GspotError } from '#cli/system/errors.ts';
import { captureRejection } from '#tests/setup/cli/matchers.ts';
import { readIgnoredPaths, buildGitignoreMatcher, listGitignorePatterns } from '#cli/repository/files/gitignore.ts';

test('a path outside the repository is not ignored, and a path that .gitignore names is', async () => {
    await using sandbox = await testdir({ '.gitignore': 'dist/\n' });

    const isIgnored = buildGitignoreMatcher(
        { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
        ['.gitignore'],
    );
    expect(['..', '../', 'dist/index.html', 'src/index.ts'].map((path) => isIgnored(path))).toStrictEqual([
        false,
        false,
        true,
        false,
    ]);
});

test('the tracked .gitignore patterns are anchored at their folders, without negations or tracked matches', async () => {
    await using sandbox = await testdir({
        '.gitignore': 'other/\n# A comment\n\n!keep.log\n*.log\n.env*\n/out\n',
        'app/.gitignore': 'cache/\n/generated/types\n',
        '.gspot/.gitignore': 'node_modules/\n',
    });

    const tracked = ['.gitignore', 'app/.gitignore', '.gspot/.gitignore', '.env.example', 'app/main.py'];
    expect(
        listGitignorePatterns(
            { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
            tracked,
        ),
    ).toStrictEqual(['other/', '*.log', '/out', '/app/**/cache/', '/app/generated/types']);
});

test('a tracked .gitignore that is missing from the working tree is refused, not read as empty', async () => {
    await using sandbox = await testdir({ '.gitignore': 'dist/\n' });

    expect(() =>
        listGitignorePatterns(
            { root: realpathSync(sandbox.path), sources: new Map(), texts: new WeakMap(), values: new Map() },
            ['.gitignore', 'app/.gitignore'],
        ),
    ).toThrow(
        expect.objectContaining({
            name: 'GspotError',
            code: 'filesystem',
            message: expect.stringContaining('app/.gitignore') as string,
        }) as GspotError,
    );
});

test('a Git failure while reading the ignored paths names the Git command and its exit code', async () => {
    await using sandbox = await testdir();
    const error = await captureRejection(readIgnoredPaths(sandbox.path, ['dist/index.js']));
    expect(error).toMatchObject({ name: 'GspotError', code: 'git' });
    expect(error.message).toStartWith('Git check-ignore failed (exit 128): ');
});
