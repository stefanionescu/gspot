import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { LINE_BREAK } from '#cli/config/system.ts';
import { stringify } from '@decimalturn/toml-patch';
import { join, dirname, delimiter } from 'node:path';
import { readFile, writeFile } from 'node:fs/promises';
import cliPackage from '#cli-package' with { type: 'json' };
import type { GithubWorkflow } from '#tests/types/setup.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { readEnvironmentVariable } from '#cli/system/environment.ts';
import { spawnGspot, runGspotStep } from '#tests/setup/cli/commands.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { buildMiseFolderEnvironment } from '#tests/setup/system/environment.ts';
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
        const initialized = await spawnGspot(sandbox.path, ['init', '--json', '--configurations', 'gspot']);
        expect(initialized.code, initialized.stdout + initialized.stderr).toBe(0);
        await runGspotStep({ root: sandbox.path, run: spawnGspot }, ['install']);
        const checked = await spawnGspot(sandbox.path, ['check', '--json']);
        expect(checked.code, checked.stdout + checked.stderr).toBe(0);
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
    await runGspotStep({ root: sandbox.path, run: spawnGspot }, ['install']);
    const workflow = Bun.YAML.parse(
        await readFile(join(sandbox.path, '.github/workflows/gspot.yml'), 'utf8'),
    ) as GithubWorkflow;
    const command = workflow.jobs['lint']!.steps.find((step) => step.name === 'Install gspot')!.run!;
    const env = {
        GITHUB_PATH: join(sandbox.path, 'github-path'),
        ...buildMiseFolderEnvironment(sandbox.path),
        MISE_CEILING_PATHS: dirname(sandbox.path),
    };

    const installed = await spawnCommand(['bash', '-e', '-c', command], { cwd: sandbox.path, env });
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const githubPath = await readFile(env.GITHUB_PATH, 'utf8');
    const added = githubPath.split(LINE_BREAK).filter((path) => path !== '');
    const result = await spawnCommand(['bash', '-e', '-c', 'gspot --version'], {
        cwd: sandbox.path,
        env: { ...env, PATH: [...added, readEnvironmentVariable('PATH') ?? ''].join(delimiter) },
    });
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.stdout.trim()).toBe(cliPackage.version);
});
