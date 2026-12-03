import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import type { StagedRun } from '#tests/types/setup.ts';
import type { RunOptions } from '#cli/types/engine/run.ts';
import { CHECK_GENERATION } from '#cli/generation/stale.ts';
import { selectCheckCode } from '#cli/configurations/registry.ts';
import { buildProgramCommand } from '#tests/setup/system/programs.ts';

export function buildRunOptions(overrides: Partial<RunOptions>): RunOptions {
    return {
        stage: 'all',
        fix: false,
        cwd: process.cwd(),
        pathArguments: [],
        selectCheckCode,
        generation: CHECK_GENERATION,
        ...overrides,
    };
}

/**
Run the given checks at the commit stage on the staged paths of a sandbox.
*/
export async function runStagedChecks(path: string, only: string[], paths: string[]): Promise<StagedRun> {
    const { report } = await runChecks(
        await openSession(path),
        buildRunOptions({ stage: 'commit', only, selection: { content: 'index', paths } }),
    );
    return {
        exitCode: report.exitCode,
        checks: report.checks.map(({ check, status, findings }) => ({
            check,
            status,
            findings: findings.map(({ file, rule }) => ({ file, rule })),
        })),
    };
}

export function buildFixerSettings(paths: string[] = ['source.txt']): string {
    return `configurations = []
[[command_check]]
id = "sandbox/fixer"
command = ${JSON.stringify(buildProgramCommand('fakes/tool'))}
fix = ${JSON.stringify(buildProgramCommand('fakes/tool', '--exit', '3'))}
paths = ${JSON.stringify(paths)}
stage = "commit"
`;
}

export function createRunResources(): Disposable[] & Disposable {
    const resources: Disposable[] = [];
    return Object.assign(resources, {
        [Symbol.dispose]: () => {
            for (const resource of resources.splice(0).toReversed()) resource[Symbol.dispose]();
        },
    });
}
