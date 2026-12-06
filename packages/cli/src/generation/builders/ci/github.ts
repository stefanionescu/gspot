import { GspotError } from '#cli/system/errors.ts';
import { GSPOT_INSTALL } from '#cli/config/manifests.ts';
import type { GeneratedFile } from '#cli/types/tools.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import { YAML_FORMAT } from '#cli/config/parsers/formats.ts';
import type { SetupReference } from '#cli/types/repository.ts';
import { formatHeader } from '#cli/generation/builders/header.ts';
import { Scalar, Document, type Node, type YAMLMap, type YAMLSeq } from 'yaml';
import type { Pipeline, ActionPin, JobCommand } from '#cli/types/generation.ts';
import { WORKFLOW_EXPRESSION } from '#cli/config/configurations/github-actions.ts';
import { listCheckLines, buildGspotTools } from '#cli/generation/builders/ci/jobs.ts';

import {
    CI_PINS,
    CI_DIFF_LINES,
    CI_STEP_NAMES,
    GITHUB_EVENTS,
    GITHUB_WORKFLOW,
    CHECKOUT_OPTIONS,
    CI_BASE_VARIABLE,
    CI_TIMEOUT_MINUTES,
    GITHUB_CONCURRENCY,
    GITHUB_PUSH_CONDITION,
    GITHUB_BASE_EXPRESSION,
    GITHUB_EXPRESSION_MESSAGE,
} from '#cli/config/generation/builders.ts';

function buildActionPin({ name, sha, version }: ActionPin): Scalar {
    const node = new Scalar(`${name}@${sha}`);
    node.comment = ` ${version}`;
    return node;
}

function spaceWorkflowGroups(workflow: Document): void {
    const root = workflow.contents as YAMLMap<Scalar, Node>;
    for (const { key } of root.items.slice(1)) key.spaceBefore = true;
    const jobs = workflow.get('jobs', true) as YAMLMap<Scalar, YAMLMap<Scalar, Node>>;
    for (const { key } of jobs.items.slice(1)) key.spaceBefore = true;
    for (const { value } of jobs.items) {
        const steps = (value as YAMLMap<Scalar, Node>).get('steps') as YAMLSeq<Node>;
        for (const step of steps.items.slice(1)) step.spaceBefore = true;
    }
}

/**
Write the workflow of the given jobs. Each job checks out the repository and sets up mise on its runner, then runs its
own steps.
*/
function formatGithubWorkflow(
    jobs: ReadonlyArray<{ id: string; name?: string; runner: string; steps: ReadonlyArray<Record<string, unknown>> }>,
): string {
    const written = jobs.map(({ id, name, runner, steps }): [string, Record<string, unknown>] => [
        id,
        {
            ...(name !== undefined && { name }),
            'runs-on': runner,
            'timeout-minutes': CI_TIMEOUT_MINUTES,
            if: GITHUB_PUSH_CONDITION,
            defaults: { run: { shell: 'bash' } },
            steps: [
                {
                    name: CI_STEP_NAMES.checkout,
                    uses: buildActionPin(CI_PINS.actions.checkout),
                    with: CHECKOUT_OPTIONS,
                },
                {
                    name: CI_STEP_NAMES.mise,
                    uses: buildActionPin(CI_PINS.actions.mise),
                    with: { version: CI_PINS.mise.version, cache: false },
                },
                ...steps,
            ],
        },
    ]);
    const workflow = new Document(
        {
            name: 'gspot',
            on: GITHUB_EVENTS,
            permissions: { contents: 'read' },
            concurrency: GITHUB_CONCURRENCY,
            jobs: Object.fromEntries(written),
        },
        { aliasDuplicateObjects: false },
    );
    spaceWorkflowGroups(workflow);
    return workflow.toString(YAML_FORMAT);
}

/**
List the steps of a job before its checks: install the tools of gspot and put them on the search path, run the setup
command and the installs of the projects, then run gspot install and check that it changed no file.
*/
function listSetupSteps(pipeline: Pipeline, tools: readonly string[]): Array<Record<string, unknown>> {
    const miseInstall = ['mise', 'install', ...tools]
        .map((argument) => (UNQUOTED_ARGUMENT.test(argument) ? argument : `'${argument.replaceAll("'", "'\"'\"'")}'`))
        .join(' ');
    const miseBinPaths = ['mise', 'bin-paths', ...tools]
        .map((argument) => (UNQUOTED_ARGUMENT.test(argument) ? argument : `'${argument.replaceAll("'", "'\"'\"'")}'`))
        .join(' ');
    return [
        { name: CI_STEP_NAMES.gspot, run: `${miseInstall}\n${miseBinPaths} >> "$GITHUB_PATH"` },
        ...(pipeline.setupCommand === undefined
            ? []
            : [
                  {
                      name: CI_STEP_NAMES.setup,
                      run: pipeline.setupCommand
                          .map((argument) =>
                              UNQUOTED_ARGUMENT.test(argument) ? argument : `'${argument.replaceAll("'", "'\"'\"'")}'`,
                          )
                          .join(' '),
                  },
              ]),
        ...(pipeline.projectInstall.length === 0
            ? []
            : [{ name: CI_STEP_NAMES.projectInstall, run: pipeline.projectInstall.join('\n') }]),
        { name: CI_STEP_NAMES.install, run: [GSPOT_INSTALL, ...CI_DIFF_LINES.github].join('\n') },
    ];
}

export function buildGithubWorkflowExample(setup: SetupReference, commands: readonly JobCommand[]): string {
    // The lines of the clone setup that install, without its last line, which runs gspot check without a base, then the
    // check that gspot install changed no file.
    const install = [...setup.clone.slice(0, -1), ...CI_DIFF_LINES.github];
    const steps = [
        { run: `${install.join('\n')}\n` },
        ...commands.map(({ command, isComparingBase }) =>
            isComparingBase ? { env: { [CI_BASE_VARIABLE]: GITHUB_BASE_EXPRESSION }, run: command } : { run: command },
        ),
    ];
    return formatGithubWorkflow([{ id: 'gspot', runner: CI_PINS.githubRunners.linux.label, steps }]);
}

/**
Build one lint job for each system, each with one mise setup. With test checks, each system also gets a tests job,
and its lint job leaves them out. Refuse a command from the repository that holds a GitHub expression: GitHub expands
it before the shell runs.
*/
export function buildGithubWorkflow(pipeline: Pipeline): GeneratedFile {
    const tools = buildGspotTools(pipeline);
    const commands = [...(pipeline.setupCommand ?? []), ...pipeline.projectInstall, ...tools];
    if (commands.some((command) => command.includes(WORKFLOW_EXPRESSION)))
        throw new GspotError('settings', GITHUB_EXPRESSION_MESSAGE);
    const setupSteps = listSetupSteps(pipeline, tools);
    const platforms = pipeline.operatingSystems;
    const jobs = listCheckLines(pipeline, tools).flatMap(([id, { command, isComparingBase }]) => {
        const run = `${command}\n`;
        const steps = [
            ...setupSteps,
            {
                name: isComparingBase ? CI_STEP_NAMES.check : CI_STEP_NAMES.test,
                ...(isComparingBase ? { env: { [CI_BASE_VARIABLE]: GITHUB_BASE_EXPRESSION }, run } : { run }),
            },
        ];
        return platforms.map((platform) => {
            const runner = CI_PINS.githubRunners[platform].label;
            return platforms.length === 1
                ? { id, runner, steps }
                : { id: `${id}-${platform}`, name: `${id} (${platform})`, runner, steps };
        });
    });
    return { path: GITHUB_WORKFLOW, content: `${formatHeader(GITHUB_WORKFLOW)}${formatGithubWorkflow(jobs)}` };
}
