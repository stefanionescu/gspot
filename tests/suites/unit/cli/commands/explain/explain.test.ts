import { test, expect } from 'bun:test';
import { commitAll } from '#tests/setup/system/git.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { pathOutputSchema } from '#tests/schemas/setup.ts';
import { CLEAN_BASH_SCRIPT } from '#tests/config/setup/languages.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { PATH_IGNORE, EXPLAIN_SETTINGS, UNKNOWN_SUBJECT_CASES } from '#tests/config/commands/lookup.ts';

test('a configuration name stays a name, and a tracked or ./ path explains the file', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': EXPLAIN_SETTINGS,
        bash: CLEAN_BASH_SCRIPT,
        'api/build.sh': CLEAN_BASH_SCRIPT,
        'shellcheck/run.sh': CLEAN_BASH_SCRIPT,
    });

    commitAll(sandbox.path);
    const configuration = await runGspot(sandbox.path, ['explain', 'bash', '--json']);
    expect(configuration.code, configuration.stdout + configuration.stderr).toBe(0);
    expect(JSON.parse(configuration.stdout)).toMatchObject({
        kind: 'configuration',
        subject: 'bash',
    });
    const script = await runGspot(sandbox.path, ['explain', './api/build.sh', '--json']);
    expect(script.code, script.stdout + script.stderr).toBe(0);
    expect(pathOutputSchema.parse(JSON.parse(script.stdout))).toMatchObject({
        kind: 'path',
        subject: 'api/build.sh',
        path: 'api/build.sh',
        scope: 'api',
        fileKind: 'source',
        ignores: [PATH_IGNORE],
    });
});

test.each([...UNKNOWN_SUBJECT_CASES])(
    'explain of %s fails with an arguments error that names the subject',
    async (subject, named) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': EXPLAIN_SETTINGS,
            'api/build.sh': CLEAN_BASH_SCRIPT,
        });

        commitAll(sandbox.path);
        const result = await runGspot(sandbox.path, ['explain', subject, '--json']);
        expect(result.code, result.stdout + result.stderr).toBe(2);
        expect(JSON.parse(result.stdout)).toMatchObject({
            error: 'arguments',
            message: expect.stringContaining(named) as string,
        });
    },
);
