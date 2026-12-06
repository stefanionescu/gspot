import { parse } from 'yaml';
import { testdir } from 'testdirs';
import { existsSync } from 'node:fs';
import { join, delimiter } from 'node:path';
import type { Pipeline } from '#cli/types/generation.ts';
import type { CiProvider } from '#cli/types/repository.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { CI_JOB_NAME } from '#cli/config/generation/builders.ts';
import { environment } from '#tests/setup/system/environment.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { buildGithubWorkflow } from '#cli/generation/builders/ci/github.ts';
import { buildGitlabWorkflow } from '#cli/generation/builders/ci/gitlab.ts';
import { SETUP_ARGUMENTS, MISE_EXEC_VARIABLE } from '#tests/config/setup/programs.ts';
import { readCallRecords, writeProgramCommand } from '#tests/setup/system/programs.ts';
import type { GithubWorkflow, GitlabPipeline, PipelineScriptRun, PipelineScriptOptions } from '#tests/types/setup.ts';

/**
Run the script of a job with fakes of mise and gspot, and record the calls of gspot. With `setupExit`, the pipeline also
runs a fake setup command that records its call, prints to both streams, and exits with the given code.
*/
export async function runPipelineScript(
    provider: CiProvider,
    pipeline: Pipeline,
    options: PipelineScriptOptions,
): Promise<PipelineScriptRun> {
    const { untracked, setupExit } = options;
    await using sandbox = await createGitSandbox(untracked === undefined ? {} : { [untracked]: 'cached\n' });
    await using programs = await testdir();
    const commands = join(programs.path, 'commands.log');
    // Bun drops an options separator that directly follows the script, so the fake of mise always takes its option.
    const install = ['--install-exit', String(options.installExit ?? 0), '--'];
    const bin = await writeProgramCommand(programs.path, 'bin/mise', 'fakes/mise', ...install);
    const recording = ['--record', commands, '--environment', MISE_EXEC_VARIABLE, '--'];
    await writeProgramCommand(programs.path, 'bin/gspot', 'fakes/tool', ...recording);
    let configured = pipeline;
    if (setupExit !== undefined) {
        const output = ['--stdout', 'setup out\n', '--stderr', 'setup err\n', '--exit', String(setupExit), '--'];
        await writeProgramCommand(programs.path, 'bin/project setup', 'fakes/tool', '--record', commands, ...output);
        configured = { ...pipeline, setupCommand: [join(bin, 'project setup'), ...SETUP_ARGUMENTS] };
    }
    const script =
        provider === 'github'
            ? (parse(buildGithubWorkflow(configured).content) as GithubWorkflow).jobs[
                  options.job ?? CI_JOB_NAME
              ]!.steps.flatMap((step) => step.run ?? [])
            : (parse(buildGitlabWorkflow(configured).content) as GitlabPipeline).gspot.script;
    const result = await spawnCommand(['bash', '-e', '-c', script.join('\n')], {
        cwd: sandbox.path,
        env: {
            PATH: `${bin}${delimiter}${environment['PATH'] ?? ''}`,
            GITHUB_PATH: join(programs.path, 'github-path'),
            ...options.env,
        },
    });
    return { ...result, calls: existsSync(commands) ? await readCallRecords(commands) : [] };
}
