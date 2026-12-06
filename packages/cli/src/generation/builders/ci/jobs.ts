import type { Session } from '#cli/types/tools.ts';
import { GSPOT_CHECK } from '#cli/config/manifests.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import type { Pipeline, JobCommand } from '#cli/types/generation.ts';
import { CI_JOB_NAME, TEST_CHECK_NAME, CI_BASE_ARGUMENTS } from '#cli/config/generation/builders.ts';

export function buildGspotTools(pipeline: Pipeline): string[] {
    const { packageManager } = pipeline;
    const tools = [pipeline.node, `npm:${cliPackage.name}[allow_low_downloads=true]@${pipeline.version}`];
    if (packageManager?.version !== undefined && packageManager.name !== 'npm')
        tools.push(`${packageManager.name}@${packageManager.version}`);
    return tools;
}

/**
Give each job its check command, which starts with gspotCheck. The lint job compares with the base. The tests job takes
the name of the checks it runs. It runs every suite in full, because a test reads files that no list of extensions
names, such as templates and fixtures.
*/
export function buildJobCommands(testChecks: readonly string[], gspotCheck: string): Record<string, JobCommand> {
    const lint = `${gspotCheck} ${CI_BASE_ARGUMENTS}`;
    if (testChecks.length === 0) return { [CI_JOB_NAME]: { command: lint, isComparingBase: true } };
    const checks = testChecks.join(',');
    return {
        [CI_JOB_NAME]: { command: `${lint} --skip ${checks}`, isComparingBase: true },
        [TEST_CHECK_NAME]: { command: `${gspotCheck} --only ${checks}`, isComparingBase: false },
    };
}

/**
Give each job of a pipeline the line that runs its checks under mise exec, which loads the [env] of the mise config
files of the repository. A command check reads those variables, and the search path of the job holds the tools without
them.
*/
export function listCheckLines(pipeline: Pipeline, tools: readonly string[]): Array<[string, JobCommand]> {
    const miseExec = ['mise', 'exec', ...tools, '--']
        .map((argument) => (UNQUOTED_ARGUMENT.test(argument) ? argument : `'${argument.replaceAll("'", "'\"'\"'")}'`))
        .join(' ');
    const commands = Object.entries(buildJobCommands(pipeline.testChecks, GSPOT_CHECK));
    return commands.map(([name, { command, isComparingBase }]) => [
        name,
        { command: `${miseExec} ${command}`, isComparingBase },
    ]);
}

/**
List the checks that run a test suite. Each one takes the name tests, in a testing configuration such as vitest and in a
language configuration such as swift.
*/
export function listTestChecks(session: Session): string[] {
    const checks = session.configuredChecks
        .filter(
            ({ check, configuration }) =>
                configuration !== undefined && check.id === `${configuration.name}/${TEST_CHECK_NAME}`,
        )
        .map(({ check }) => check.id);
    return [...new Set(checks)];
}
