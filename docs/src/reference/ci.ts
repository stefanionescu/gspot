import { CLI_REFERENCE } from '@gspothq/cli/reference';
import type { YamlValue, YamlScalar, YamlCollection, SetupReference } from '#docs/types/reference.ts';

import {
    YAML_INDENT,
    GITLAB_PATH_LINES,
    GITHUB_BASE_LABELS,
    GITLAB_BASE_LABELS,
    TEST_CHECKS_EXAMPLE,
} from '#docs/config/reference.ts';

const { ci } = CLI_REFERENCE;

function indentLines(lines: readonly string[]): string[] {
    return lines.map((line) => `${YAML_INDENT}${line}`);
}

function formatSequenceEntry([first = '', ...rest]: readonly string[]): string[] {
    return [`- ${first}`, ...indentLines(rest)];
}

/**
Quote every string, so that a value such as `**` or `0` stays a string. A value that holds a double quote goes in
single quotes, so that it reads as it does in the shell.
*/
function formatYamlScalar(value: YamlScalar): string {
    if (typeof value !== 'string') return String(value);
    return value.includes('"') ? `'${value.replaceAll("'", "''")}'` : JSON.stringify(value);
}

function formatYamlBlock(value: YamlCollection): string[] {
    const isSequence = Array.isArray(value);
    const entries: Array<[string, YamlValue]> = isSequence
        ? value.map((child: YamlValue): [string, YamlValue] => ['-', child])
        : Object.entries(value);
    return entries.flatMap(([key, child]) => {
        const prefix = isSequence ? '-' : `${key}:`;
        if (typeof child !== 'object') return [`${prefix} ${formatYamlScalar(child)}`];
        if (Object.keys(child).length === 0) return [`${prefix} {}`];
        const lines = formatYamlBlock(child);
        if (isSequence && !Array.isArray(child)) return formatSequenceEntry(lines);
        return [prefix, ...indentLines(lines)];
    });
}

function formatActionPin({ name, sha, version }: { name: string; sha: string; version: string }): string {
    return `${name}@${sha} # ${version}`;
}

/**
List the lines of `clone` that install, without its last line, which runs gspot check without a base.
*/
function listInstallLines({ clone }: SetupReference): string[] {
    return clone.slice(0, -1);
}

/**
List the two check commands: the checks without the tests against the base, then every test suite in full.
*/
function listCheckLines({ start }: SetupReference): [string, string] {
    return [
        `${start} check --base "$${ci.baseVariable}" --skip ${TEST_CHECKS_EXAMPLE}`,
        `${start} check --only ${TEST_CHECKS_EXAMPLE}`,
    ];
}

/**
List the base of each GitHub and GitLab event as a workflow writes it.
*/
export function listCiBaseRows(): Array<{ label: string; base: string }> {
    return [
        ...GITHUB_BASE_LABELS.map(([event, label]) => ({ label, base: `\${{ ${ci.github.bases[event]} }}` })),
        ...GITLAB_BASE_LABELS.map(([event, label]) => ({ label, base: `$${ci.gitlab.bases[event]}` })),
    ];
}

/**
List the steps that any pipeline runs once it sets the base: the frozen install of the dependencies, gspot install,
the check that it changed no file, gspot check against the base, and the tests.
*/
export function listPipelineSteps(setup: SetupReference): string[] {
    return [...listInstallLines(setup), ...ci.gitlab.diffLines, ...listCheckLines(setup)];
}

export function buildGithubWorkflowExample(setup: SetupReference): string {
    const { checkout, mise } = ci.pins.actions;
    const [lint, tests] = listCheckLines(setup);
    const steps = [
        [`uses: ${formatActionPin(checkout)}`, 'with:', ...indentLines(formatYamlBlock(ci.checkout))],
        [`uses: ${formatActionPin(mise)}`, 'with:', ...indentLines(formatYamlBlock({ version: ci.pins.mise.version }))],
        ['run: |', ...indentLines([...listInstallLines(setup), ...ci.github.diffLines])],
        ['env:', ...indentLines(formatYamlBlock({ [ci.baseVariable]: ci.github.base })), `run: ${lint}`],
        [`run: ${tests}`],
    ];
    const job = [
        `runs-on: ${ci.pins.githubRunners.linux.label}`,
        `timeout-minutes: ${String(ci.timeoutMinutes)}`,
        `if: ${formatYamlScalar(ci.github.pushCondition)}`,
        ...formatYamlBlock({ defaults: { run: { shell: 'bash' } } }),
        'steps:',
        ...indentLines(steps.flatMap((step) => formatSequenceEntry(step))),
    ];
    const workflow = [
        ['name: gspot'],
        ['on:', ...indentLines(formatYamlBlock(ci.github.events))],
        formatYamlBlock({ permissions: { contents: 'read' } }),
        ['concurrency:', ...indentLines(formatYamlBlock(ci.github.concurrency))],
        ['jobs:', ...indentLines(['gspot:', ...indentLines(job)])],
    ];
    return `${workflow.map((lines) => lines.join('\n')).join('\n\n')}\n`;
}

export function buildGitlabJobExample(setup: SetupReference): string {
    const script = [...GITLAB_PATH_LINES, `${ci.baseVariable}="${ci.gitlab.base}"`, ...listPipelineSteps(setup)];
    const job = {
        image: ci.gitlab.image,
        timeout: `${String(ci.timeoutMinutes)}m`,
        variables: ci.gitlab.variables,
        cache: ci.gitlab.cache,
        rules: ci.gitlab.rules,
        script,
    };
    return `${formatYamlBlock({ gspot: job }).join('\n')}\n`;
}
