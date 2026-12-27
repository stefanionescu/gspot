import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { CLI_REFERENCE } from '#cli/reference.ts';
import { openSession } from '#cli/engine/session.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { readFile, writeFile } from 'node:fs/promises';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { GITHUB_WORKFLOW } from '#cli/config/generation/builders.ts';
import { CALLER_WORKFLOW } from '#tests/config/setup/configurations.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CLI_BIN, parsePassingReport } from '#tests/setup/cli/commands.ts';

import {
    COMPOSITE_ACTION,
    CHECKOUT_WORKFLOW,
    REQUIRED_INPUT_WORKFLOW,
    TEMPLATE_INJECTION_WORKFLOW,
} from '#tests/config/integration/infrastructure.ts';

test('the generated GitHub workflow passes actionlint', async () => {
    await using sandbox = await createGitSandbox({ 'README.md': '# Workflow test\n' });

    commitAll(sandbox.path);
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        buildSandboxSettings(['github-actions'], { level: 'all', rules: true }),
    );
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const ci = await spawnCommand([process.execPath, CLI_BIN, 'set', 'ci.enabled', 'true'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(ci.code, ci.stdout + ci.stderr).toBe(0);
    const workflow = join(sandbox.path, GITHUB_WORKFLOW);
    const generated = await readFile(workflow);
    const headerEnd = generated.indexOf('\n');
    const body = generated.subarray(headerEnd + 1);
    await createFileTree(sandbox.path, { '.github/workflows/accepted.yml': body.toString('utf8') });
    const resultOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'github-actions/actionlint', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    const result = { ...resultOutput, report: runReportSchema.parse(JSON.parse(resultOutput.stdout)) };
    expect(result.code, result.stderr + result.stdout).toBe(0);
    expect(result.report.checks).toMatchObject([
        { check: 'github-actions/actionlint', status: 'passed', findings: [] },
    ]);
});

test('the GitHub workflows that the CI page documents pass actionlint, zizmor, and workflow-shape', async () => {
    const workflows = CLI_REFERENCE.ci.pipelines.map(({ label, github }): [string, string] => [
        `.github/workflows/${label.toLowerCase()}.yml`,
        github,
    ]);
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['github-actions'], { level: 'all' }),
        ...Object.fromEntries(workflows),
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const checks = 'github-actions/actionlint,github-actions/zizmor,github-actions/workflow-shape';
    const resultOutput = await spawnCommand([process.execPath, CLI_BIN, 'check', '--only', checks, '--json'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    const result = { ...resultOutput, report: runReportSchema.parse(JSON.parse(resultOutput.stdout)) };
    expect(result.code, result.stderr + result.stdout).toBe(0);
    expect(result.report.checks.map(({ check, status, findings }) => ({ check, status, findings }))).toStrictEqual([
        { check: 'github-actions/actionlint', status: 'passed', findings: [] },
        { check: 'github-actions/workflow-shape', status: 'passed', findings: [] },
        { check: 'github-actions/zizmor', status: 'passed', findings: [] },
    ]);
});

test('actionlint reports a missing required input of a same-repository reusable workflow and keeps the authored files', async () => {
    const workflow = CALLER_WORKFLOW;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['github-actions']),
        '.github/workflows/caller.yml': workflow,
        '.github/workflows/called.yml': REQUIRED_INPUT_WORKFLOW,
    });
    const failedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'github-actions/actionlint', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    const failed = runReportSchema.parse(JSON.parse(failedOutput.stdout)).checks[0]!;
    expect(failed.status, JSON.stringify(failed)).toBe('failed');
    expect(failed.findings.map(({ file, line, column, rule }) => ({ file, line, column, rule }))).toStrictEqual([
        { file: '.github/workflows/caller.yml', line: 4, column: 11, rule: 'workflow-call' },
    ]);
    await writeFile(
        join(sandbox.path, '.github/workflows/caller.yml'),
        `${workflow}    with:\n      greeting: Hello\n`,
    );
    const resultOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'github-actions/actionlint', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    const result = runReportSchema.parse(JSON.parse(resultOutput.stdout)).checks[0]!;
    expect(result).toMatchObject({ status: 'passed', findings: [] });
});

test('zizmor at level basic checks workflows and composite actions in the root and a scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['github-actions'], {
            scopes: [{ path: 'app', configurations: ['github-actions'] }],
        }),
        '.github/workflows/source.yml': TEMPLATE_INJECTION_WORKFLOW,
        '.github/workflows/build.yml': CHECKOUT_WORKFLOW,
        '.github/actions/greet/action.yml': COMPOSITE_ACTION,
        'app/.github/workflows/build.yml': CHECKOUT_WORKFLOW,
        'app/.github/actions/greet/action.yaml': COMPOSITE_ACTION,
    });

    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const failedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'github-actions/zizmor', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    const failed = runReportSchema.parse(JSON.parse(failedOutput.stdout));
    expect(failed.exitCode, JSON.stringify(failed)).toBe(1);
    expect(failed.checks.flatMap(({ findings }) => findings).map(({ file, rule }) => ({ file, rule }))).toStrictEqual([
        { file: '.github/actions/greet/action.yml', rule: 'template-injection' },
        { file: '.github/workflows/source.yml', rule: 'template-injection' },
        { file: 'app/.github/actions/greet/action.yaml', rule: 'template-injection' },
    ]);
    await writeFile(join(sandbox.path, '.github/workflows/source.yml'), CHECKOUT_WORKFLOW);
    for (const path of ['.github/actions/greet/action.yml', 'app/.github/actions/greet/action.yaml'])
        await writeFile(
            join(sandbox.path, path),
            COMPOSITE_ACTION.replace(
                '          run: echo "${{ inputs.message }}"',
                '          env:\n              MESSAGE: ${{ inputs.message }}\n          run: echo "$MESSAGE"',
            ),
        );
    const correctedOutput = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'github-actions/zizmor', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(parsePassingReport(correctedOutput).checks).toMatchObject([
        { check: 'github-actions/zizmor', scope: '' },
        { check: 'github-actions/zizmor', scope: 'app' },
    ]);
});
