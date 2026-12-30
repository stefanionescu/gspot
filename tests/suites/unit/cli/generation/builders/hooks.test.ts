import { test, expect } from 'bun:test';
import { join, delimiter } from 'node:path';
import { openSession } from '#cli/engine/session.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { chmod, realpath, writeFile } from 'node:fs/promises';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { environment } from '#tests/setup/system/environment.ts';
import { buildGeneratedFiles } from '#cli/generation/generate.ts';
import { HOOK_CASES } from '#tests/config/generation/builders.ts';
import { HOOKS_SETTINGS } from '#tests/config/setup/sandboxes.ts';
import { buildHookFiles } from '#cli/generation/builders/hooks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { selectStartRunner } from '#cli/repository/projects/runner.ts';
import { START_COMMANDS } from '#tests/config/setup/configurations.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test('gspot writes check hooks without unused Git LFS hooks', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: HOOKS_SETTINGS }),
    });
    const written = buildGeneratedFiles(await openSession(sandbox.path)).files.filter((file) =>
        file.path.startsWith(`${GSPOT_PATHS.hooks}/`),
    );
    expect(written.map((file) => file.path)).toStrictEqual(
        ['commit-msg', 'pre-commit', 'pre-push'].map((name) => `${GSPOT_PATHS.hooks}/${name}`),
    );
});

test.each(START_COMMANDS)(
    'each $manager hook script starts gspot to run one check, with gspot.toml below the Git top level',
    async ({ packageManager, launcher, prefix }) => {
        const folder = 'project';
        await using sandbox = await createGitSandbox({
            [join(folder, 'gspot.toml')]: buildSandboxSettings([], { rules: true }),
            'node_modules/@gspothq/cli/package.json': '{}',
        });

        const root = join(sandbox.path, folder);
        if (packageManager !== undefined)
            await writeFile(
                join(root, 'package.json'),
                JSON.stringify({
                    packageManager,
                    devDependencies: { '@gspothq/cli': '1.2.3' },
                }),
            );
        const files = buildHookFiles(
            selectStartRunner(root, []),
            HOOK_CASES.map(([name]) => name),
            { hasLfsFiles: false },
        );
        await writeProgramCommand(
            sandbox.path,
            launcher,
            'fakes/tool',
            '--record',
            '-',
            '--environment',
            'GSPOT_HOOK',
            '--',
        );
        const cwd = await realpath(sandbox.path);
        for (const [index, [name, commandArguments]] of HOOK_CASES.entries()) {
            const file = files[index]!;
            expect(file).toMatchObject({ executable: true });
            const path = join(sandbox.path, name);
            await writeFile(path, file.content);
            await chmod(path, 0o755);
            const result = await spawnCommand(
                ['git', '-c', `core.hooksPath=${sandbox.path}`, 'hook', 'run', name, '--', ...commandArguments],
                {
                    cwd: sandbox.path,
                    env: {
                        PATH: `${join(sandbox.path, 'bin')}${delimiter}${environment['PATH'] ?? ''}`,
                    },
                },
            );
            expect(result.code, result.stdout + result.stderr).toBe(0);
            const suffix = name === 'commit-msg' ? [join(cwd, 'message')] : [...commandArguments];
            const selector = name === 'pre-commit' ? ['--staged', '--only', 'commit'] : ['--hook', name, '--'];
            expect(JSON.parse(result.stderr)).toStrictEqual({
                arguments: [...prefix, 'check', ...selector, ...suffix],
                environment: { GSPOT_HOOK: null },
                cwd,
            });
        }
    },
);
