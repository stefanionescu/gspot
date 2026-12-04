import { getUvPin } from '#cli/tools/pins.ts';
import { GspotError } from '#cli/system/errors.ts';
import { getRequired } from '#cli/system/tables.ts';
import { NODE_PROGRAM } from '#cli/config/system.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import { CI_PINS } from '#cli/config/settings/tables.ts';
import { CI_NODE } from '#cli/config/tools/installers.ts';
import { findEnclosingFolder } from '#cli/system/paths.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { readMisePin } from '#cli/repository/projects/pin.ts';
import { STRICT_MODE } from '#cli/config/configurations/bash.ts';
import { formatHeader } from '#cli/generation/builders/header.ts';
import type { Session, GeneratedFile } from '#cli/types/tools.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { quoteCommand, quoteArgument } from '#cli/system/text/quoting.ts';
import { isWorkspaceMember } from '#cli/repository/projects/workspaces.ts';
import { PACKAGE_JSON, LOCKFILE_ROWS } from '#cli/config/parsers/projects.ts';
import type { SetupReference, PackageManagerPin } from '#cli/types/repository.ts';
import { WORKFLOW_EXPRESSION } from '#cli/config/configurations/github-actions.ts';
import { Scalar, Document, type Node, stringify, type YAMLMap, type YAMLSeq } from 'yaml';
import { FROZEN_INSTALLS, PACKAGE_MANAGER_RUNNERS } from '#cli/config/repository/projects.ts';
import { GSPOT_CHECK, GSPOT_PATHS, GSPOT_INSTALL, MISE_CONFIG_FILE } from '#cli/config/manifests.ts';
import type { Pipeline, ActionPin, GitlabJob, JobCommand, CiReference, FrozenLockfile } from '#cli/types/generation.ts';

import {
    findPackageManagerPin,
    buildPackageManagerCommand,
    buildFrozenInstallArguments,
} from '#cli/repository/projects/package-manager.ts';
import {
    CI_JOB_NAME,
    GITLAB_CACHE,
    GITLAB_RULES,
    CI_DIFF_LINES,
    CI_STEP_NAMES,
    GITHUB_EVENTS,
    GITHUB_WORKFLOW,
    GITLAB_WORKFLOW,
    TEST_CHECK_NAME,
    CHECKOUT_OPTIONS,
    CI_BASE_VARIABLE,
    GITLAB_BASE_LINE,
    GITLAB_VARIABLES,
    CI_BASE_ARGUMENTS,
    CI_TESTS_JOB_NAME,
    GITLAB_MISE_IMAGE,
    CI_TIMEOUT_MINUTES,
    GITHUB_CONCURRENCY,
    GITHUB_EVENT_BASES,
    GITLAB_EVENT_BASES,
    GITHUB_PUSH_CONDITION,
    CI_EXAMPLE_TEST_CHECKS,
    GITHUB_BASE_EXPRESSION,
    GITHUB_EXPRESSION_MESSAGE,
} from '#cli/config/generation/builders.ts';

function buildActionPin({ name, sha, version }: ActionPin): Scalar {
    const node = new Scalar(`${name}@${sha}`);
    node.comment = ` ${version}`;
    return node;
}

function buildActionSteps(): Array<Record<string, unknown>> {
    return [
        { name: CI_STEP_NAMES.checkout, uses: buildActionPin(CI_PINS.actions.checkout), with: CHECKOUT_OPTIONS },
        {
            name: CI_STEP_NAMES.mise,
            uses: buildActionPin(CI_PINS.actions.mise),
            with: { version: CI_PINS.mise.version, cache: false },
        },
    ];
}

function buildGspotTools(pipeline: Pipeline): string[] {
    const { packageManager } = pipeline;
    const tools = [pipeline.node, `npm:${cliPackage.name}[allow_low_downloads=true]@${pipeline.version}`];
    if (packageManager?.version !== undefined && packageManager.name !== 'npm')
        tools.push(`${packageManager.name}@${packageManager.version}`);
    return tools;
}

/**
Run the checks under mise exec, which loads the [env] of the mise config files of the repository. A command check
reads those variables, and the search path of the job holds the tools without them.
*/
function buildCheckLine(tools: readonly string[], checkCommand: string): string {
    return `${quoteCommand(['mise', 'exec', ...tools, '--'])} ${checkCommand}`;
}

function buildGithubJob(runner: string, steps: Array<Record<string, unknown>>): Record<string, unknown> {
    return {
        'runs-on': runner,
        'timeout-minutes': CI_TIMEOUT_MINUTES,
        if: GITHUB_PUSH_CONDITION,
        defaults: { run: { shell: 'bash' } },
        steps,
    };
}

function buildCheckStep({ isComparingBase }: JobCommand, run: string): Record<string, unknown> {
    return isComparingBase ? { env: { [CI_BASE_VARIABLE]: GITHUB_BASE_EXPRESSION }, run } : { run };
}

function buildJob(
    pipeline: Pipeline,
    platform: Pipeline['operatingSystems'][number],
    jobCommand: JobCommand,
): Record<string, unknown> {
    const machine = CI_PINS.githubRunners[platform];
    const tools = buildGspotTools(pipeline);
    return buildGithubJob(platform === 'linux' ? pipeline.linuxRunner : machine.label, [
        ...buildActionSteps(),
        {
            name: CI_STEP_NAMES.gspot,
            run: `${quoteCommand(['mise', 'install', ...tools])}\n${quoteCommand(['mise', 'bin-paths', ...tools])} >> "$GITHUB_PATH"`,
        },
        ...(pipeline.setupCommand === undefined
            ? []
            : [{ name: CI_STEP_NAMES.setup, run: quoteCommand(pipeline.setupCommand) }]),
        ...(pipeline.projectInstall.length === 0
            ? []
            : [{ name: CI_STEP_NAMES.projectInstall, run: pipeline.projectInstall.join('\n') }]),
        { name: CI_STEP_NAMES.install, run: [GSPOT_INSTALL, ...CI_DIFF_LINES.github].join('\n') },
        {
            name: jobCommand.isComparingBase ? CI_STEP_NAMES.check : CI_STEP_NAMES.test,
            ...buildCheckStep(jobCommand, `${buildCheckLine(tools, jobCommand.command)}\n`),
        },
    ]);
}

/**
Give each job its check command, which starts with gspotCheck. The lint job compares with the base. The tests job runs
every suite in full, because a test reads files that no list of extensions names, such as templates and fixtures.
*/
function buildJobCommands(testChecks: readonly string[], gspotCheck: string): Record<string, JobCommand> {
    const lint = `${gspotCheck} ${CI_BASE_ARGUMENTS}`;
    if (testChecks.length === 0) return { [CI_JOB_NAME]: { command: lint, isComparingBase: true } };
    const checks = testChecks.join(',');
    return {
        [CI_JOB_NAME]: { command: `${lint} --skip ${checks}`, isComparingBase: true },
        [CI_TESTS_JOB_NAME]: { command: `${gspotCheck} --only ${checks}`, isComparingBase: false },
    };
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

function formatGithubWorkflow(jobs: Record<string, unknown>): string {
    const workflow = new Document(
        { name: 'gspot', on: GITHUB_EVENTS, permissions: { contents: 'read' }, concurrency: GITHUB_CONCURRENCY, jobs },
        { aliasDuplicateObjects: false },
    );
    spaceWorkflowGroups(workflow);
    return workflow.toString({ lineWidth: 0 });
}

/**
Write a GitLab job that installs the tools, runs the install lines, then runs the checks. The line that sets the base
joins the first check, which compares with the base.
*/
function formatGitlabJob({ tools, install, checks, stage, cache }: GitlabJob): string {
    const [lint, ...tests] = checks;
    const binPaths = quoteCommand(['mise', 'bin-paths', ...tools]);
    const script = [
        STRICT_MODE,
        quoteCommand(['mise', 'install', ...tools]),
        `PATH="$(${binPaths} | paste -sd : -):\${PATH}"`,
        'export PATH',
        ...install,
        [GITLAB_BASE_LINE, lint].join('\n'),
        ...tests,
    ];
    const job = {
        image: GITLAB_MISE_IMAGE,
        stage,
        timeout: `${String(CI_TIMEOUT_MINUTES)}m`,
        variables: GITLAB_VARIABLES,
        cache,
        rules: GITLAB_RULES,
        script,
    };
    return stringify({ gspot: job }, { lineWidth: 0 });
}

function readProjectPackageManager(
    session: Session,
    scopePath: string,
    name: PackageManagerPin['name'],
): PackageManagerPin {
    const packageJson = readPackageJson(session.root, joinScope(scopePath, PACKAGE_JSON));
    const written = packageJson === undefined ? undefined : findPackageManagerPin(packageJson);
    return [written, session.packageManager].find((each) => each?.name === name) ?? { name };
}

/**
List the lines of the clone setup that install, without its last line, which runs gspot check without a base. Then
list the check that gspot install changed no file.
*/
function listInstallLines({ clone }: SetupReference, diffLines: readonly string[]): string[] {
    return [...clone.slice(0, -1), ...diffLines];
}

function buildGithubWorkflowExample(setup: SetupReference, commands: readonly JobCommand[]): string {
    const steps = [
        ...buildActionSteps(),
        { run: `${listInstallLines(setup, CI_DIFF_LINES.github).join('\n')}\n` },
        ...commands.map((jobCommand) => buildCheckStep(jobCommand, jobCommand.command)),
    ];
    return formatGithubWorkflow({ gspot: buildGithubJob(CI_PINS.githubRunners.linux.label, steps) });
}

/**
Select the Node.js that CI runs gspot and the package managers with: the one that mise.toml pins, so CI runs what the
developers run, or the one that gspot is tested with when mise.toml pins none.
*/
export function readCiNode(root: string): string {
    const version = readMisePin(root, NODE_PROGRAM);
    return version === undefined ? CI_NODE : `${NODE_PROGRAM}@${version}`;
}

/**
Build one lint job for each system, each with one mise setup. With test checks, each system also gets a tests job,
and its lint job leaves them out. Refuse a command from the repository that holds a GitHub expression: GitHub expands
it before the shell runs.
*/
export function buildGithubWorkflow(pipeline: Pipeline): GeneratedFile {
    const commands = [...(pipeline.setupCommand ?? []), ...pipeline.projectInstall, ...buildGspotTools(pipeline)];
    if (commands.some((command) => command.includes(WORKFLOW_EXPRESSION)))
        throw new GspotError('settings', GITHUB_EXPRESSION_MESSAGE);
    const platforms = pipeline.operatingSystems;
    const jobs = Object.entries(buildJobCommands(pipeline.testChecks, GSPOT_CHECK)).flatMap(([name, command]) =>
        platforms.map((platform): [string, Record<string, unknown>] =>
            platforms.length === 1
                ? [name, buildJob(pipeline, platform, command)]
                : [`${name}-${platform}`, { name: `${name} (${platform})`, ...buildJob(pipeline, platform, command) }],
        ),
    );
    const content = `${formatHeader(GITHUB_WORKFLOW)}${formatGithubWorkflow(Object.fromEntries(jobs))}`;
    return { path: GITHUB_WORKFLOW, content };
}

export function buildGitlabWorkflow(pipeline: Pipeline): GeneratedFile {
    const tools = buildGspotTools(pipeline);
    const setup = pipeline.setupCommand === undefined ? pipeline.projectInstall : [quoteCommand(pipeline.setupCommand)];
    const checks = Object.values(buildJobCommands(pipeline.testChecks, GSPOT_CHECK)).map(({ command }) =>
        buildCheckLine(tools, command),
    );
    const install = [...setup, GSPOT_INSTALL, ...CI_DIFF_LINES.gitlab];
    const content = formatGitlabJob({ tools, install, checks, stage: '.pre', cache: GITLAB_CACHE });
    return { path: GITLAB_WORKFLOW, content: `${formatHeader(GITLAB_WORKFLOW)}${content}` };
}

/**
Build what the CI page shows for each package manager: the steps of a pipeline of the user's own, and the GitHub
workflow and the GitLab job that run them. The steps end with the checks against the base, then the tests, each started
the way the package manager of the setup starts gspot.
*/
export function buildCiReference(setups: readonly SetupReference[]): CiReference {
    const pipelines = setups.map((setup) => {
        const commands = Object.values(buildJobCommands(CI_EXAMPLE_TEST_CHECKS, `${setup.start} check`));
        const install = listInstallLines(setup, CI_DIFF_LINES.gitlab);
        const checks = commands.map(({ command }) => command);
        // GitLab keys a cache on two files at most, so the key holds the file in .gspot/ that pins the tools and the
        // file that pins gspot.
        const cache = {
            ...GITLAB_CACHE,
            key: { files: [GSPOT_PATHS.miseProject, setup.lockfile ?? MISE_CONFIG_FILE] },
        };
        const gitlab = formatGitlabJob({ tools: [], install, checks, cache });
        const github = buildGithubWorkflowExample(setup, commands);
        return { label: setup.label, steps: [...install, ...checks].join('\n'), github, gitlab };
    });
    return {
        baseVariable: CI_BASE_VARIABLE,
        timeoutMinutes: CI_TIMEOUT_MINUTES,
        bases: { github: GITHUB_EVENT_BASES, gitlab: GITLAB_EVENT_BASES },
        exampleTestChecks: CI_EXAMPLE_TEST_CHECKS,
        pipelines,
    };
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

/**
List the commands that install the locked dependencies of each scope, then the CI setup commands of its configurations.
A setup command runs with the package manager of the JavaScript install that covers its scope, so that it finds the
installed packages. That install comes from a JavaScript lockfile of the scope, or else of the nearest enclosing scope
with one, when the workspace there lists the scope.
*/
export function listProjectInstallLines(session: Session): string[] {
    const tracked = new Set(session.repository.files.map((file) => file.path));
    const node = readCiNode(session.root);
    const scopes = session.scopes.map(({ path: scopePath, configurations }) => ({
        scopePath,
        setup: configurations.flatMap((configuration) => configuration.ci_setup),
        installs: (Object.keys(FROZEN_INSTALLS) as FrozenLockfile[])
            .filter((lockfile) => tracked.has(joinScope(scopePath, lockfile)))
            .map((lockfile) => {
                const row = getRequired(LOCKFILE_ROWS, lockfile, 'lockfile');
                const packageManager =
                    'configuration' in row && row.configuration === 'javascript'
                        ? readProjectPackageManager(session, scopePath, row.packageManager)
                        : undefined;
                return { lockfile, packageManager };
            }),
    }));
    const packageManagers = new Map(
        scopes.flatMap(({ scopePath, installs }) => {
            const found = installs.map(({ packageManager }) => packageManager).find((each) => each !== undefined);
            return found === undefined ? [] : [[scopePath, found] as const];
        }),
    );
    const lockfileScopes = new Set(packageManagers.keys());
    return scopes.flatMap(({ scopePath, setup, installs }) => {
        const lockfileScope = setup.length === 0 ? undefined : findEnclosingFolder(scopePath, lockfileScopes);
        const covering =
            lockfileScope === scopePath ||
            (lockfileScope !== undefined && isWorkspaceMember(session.cache, lockfileScope, scopePath))
                ? packageManagers.get(lockfileScope)
                : undefined;
        const lines = [
            ...installs.map(({ lockfile, packageManager = getUvPin() }) =>
                buildPackageManagerCommand(
                    packageManager,
                    buildFrozenInstallArguments(lockfile, packageManager.version),
                    node,
                ),
            ),
            ...(covering === undefined
                ? []
                : setup.map((command) =>
                      buildPackageManagerCommand(
                          covering,
                          [...PACKAGE_MANAGER_RUNNERS[covering.name].execArguments, ...command],
                          node,
                      ),
                  )),
        ].map((command) => quoteCommand(command));
        return scopePath === '' ? lines : lines.map((line) => `(cd ${quoteArgument(scopePath)} && ${line})`);
    });
}
