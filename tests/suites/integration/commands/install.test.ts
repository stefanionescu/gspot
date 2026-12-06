import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { LINE_BREAK } from '#cli/config/system.ts';
import { stringify } from '@decimalturn/toml-patch';
import { join, dirname, delimiter } from 'node:path';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { readFile, writeFile } from 'node:fs/promises';
import cliPackage from '#cli-package' with { type: 'json' };
import type { GithubWorkflow } from '#tests/types/setup.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { environment } from '#tests/setup/system/environment.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { DRAFT_NOTES, UNSTAGED_PLANS } from '#tests/config/integration/general.ts';
import { commitAll, runGitStep, readHeadCommit } from '#tests/setup/system/git.ts';

test.each([true, false])(
    'init, install, and check keep the staged index, the unstaged edits, and HEAD (has commits: %p)',
    async (hasCommits) => {
        await using sandbox = await createGitSandbox({ 'plans.txt': 'committed\n' });

        if (hasCommits) commitAll(sandbox.path);
        await writeFile(join(sandbox.path, 'plans.txt'), 'staged\n');
        runGitStep(sandbox.path, ['add', 'plans.txt']);
        await writeFile(join(sandbox.path, 'plans.txt'), UNSTAGED_PLANS);
        await writeFile(join(sandbox.path, 'notes.txt'), DRAFT_NOTES);
        const staged = runGitStep(sandbox.path, ['diff', '--cached', '--binary']);
        const head = readHeadCommit(sandbox.path);
        for (const step of [['init', '--json', '--configurations', 'gspot'], ['install'], ['check', '--json']]) {
            const result = await spawnCommand([process.execPath, CLI_BIN, ...step], {
                cwd: sandbox.path,
                env: { ...GSPOT_ENVIRONMENT },
            });
            expect(result.code, result.stdout + result.stderr).toBe(0);
        }
        expect(await readFile(join(sandbox.path, 'plans.txt'), 'utf8')).toBe(UNSTAGED_PLANS);
        expect(await readFile(join(sandbox.path, 'notes.txt'), 'utf8')).toBe(DRAFT_NOTES);
        expect(runGitStep(sandbox.path, ['diff', '--cached', '--binary'])).toBe(staged);
        expect(readHeadCommit(sandbox.path)).toBe(head);
    },
);

test('the generated GitHub command installs gspot with empty mise state', async () => {
    await using sandbox = await testdir({
        'gspot.toml': stringify({
            configurations: [],
            rule_files: { enabled: false },
            ci: { enabled: true, provider: 'github' },
        }),
    });
    runGitStep(sandbox.path, ['init', '-q']);
    const generated = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(generated.code, generated.stdout + generated.stderr).toBe(0);
    const workflow = Bun.YAML.parse(
        await readFile(join(sandbox.path, '.github/workflows/gspot.yml'), 'utf8'),
    ) as GithubWorkflow;
    const command = workflow.jobs['lint']!.steps.find((step) => step.name === 'Install gspot')!.run!;
    const env = {
        GITHUB_PATH: join(sandbox.path, 'github-path'),
        MISE_CONFIG_DIR: join(sandbox.path, 'config'),
        MISE_DATA_DIR: join(sandbox.path, 'data'),
        MISE_STATE_DIR: join(sandbox.path, 'state'),
        MISE_CACHE_DIR: join(sandbox.path, 'cache'),
        MISE_CEILING_PATHS: dirname(sandbox.path),
    };

    const installed = await spawnCommand(['bash', '-e', '-c', command], { cwd: sandbox.path, env });
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const githubPath = await readFile(env.GITHUB_PATH, 'utf8');
    const added = githubPath.split(LINE_BREAK).filter((path) => path !== '');
    const result = await spawnCommand(['bash', '-e', '-c', 'gspot --version'], {
        cwd: sandbox.path,
        env: { ...env, PATH: [...added, environment['PATH'] ?? ''].join(delimiter) },
    });
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.stdout.trim()).toBe(cliPackage.version);
});
