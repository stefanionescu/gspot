import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import type { CommandFailureJson } from '#cli/types/system.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { NAMING_SCOPE_SETTINGS } from '#tests/config/commands/check.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

const FAKE_TOOL = [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/fakes/tool.ts')];
const REPORTING_CHECK = {
    command: [...FAKE_TOOL, '--line', '{file}', '--exit', '1'],
    stage: 'commit',
    output: { format: 'regex', pattern: '(?<message>.+)' },
};

test('file and folder arguments narrow the files each check gets', async () => {
    await using sandbox = await createGitSandbox({});
    const checks = ['one', 'two', 'three'].map((name) => ({
        ...REPORTING_CHECK,
        id: `sandbox/${name}`,
        paths: ['src/**', 'docs/**'],
    }));
    await createFileTree(sandbox.path, {
        'gspot.toml': buildSandboxSettings([], { rules: true, tables: stringify({ command_check: checks }) }),
        'src/selected.ts': 'selected',
        'src/other.ts': 'other',
        'docs/guide.md': '# Guide\n',
    });
    const output = await runGspot(sandbox.path, [
        'check',
        'src/selected.ts',
        'docs',
        '--only',
        'sandbox/one,sandbox/two',
        '--json',
    ]);
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    expect(output.code, output.stdout + output.stderr).toBe(1);
    expect(report.checks.map((check) => check.check)).toStrictEqual(['sandbox/one', 'sandbox/two']);
    for (const check of report.checks)
        expect(new Set(check.findings.map((finding) => finding.message))).toStrictEqual(
            new Set(['docs/guide.md', 'src/selected.ts']),
        );
});

test.each([
    {
        path: 'bash/shellcheck',
        message: 'Path bash/shellcheck matches no repository files. To name two checks, write --only a,b.',
    },
    {
        path: 'sandbox/own',
        message: 'Path sandbox/own matches no repository files. To name two checks, write --only a,b.',
    },
    { path: 'src/gone.ts', message: 'Path src/gone.ts matches no repository files.' },
])('the path $path that matches no file gets its message', async ({ path, message }) => {
    const tables = stringify({ command_check: [{ ...REPORTING_CHECK, id: 'sandbox/own', paths: ['*'] }] });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables }),
        'README.md': '# Example\n',
    });
    const result = await runGspot(sandbox.path, ['check', '--only', 'sandbox/own', path, '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchObject({ error: 'arguments', message });
});

test('--only repeats and leaves the paths after it as paths', async () => {
    await using sandbox = await createGitSandbox({});
    const checks = ['one', 'two', 'three'].map((name) => ({
        ...REPORTING_CHECK,
        id: `sandbox/${name}`,
        paths: ['src/**'],
    }));
    await createFileTree(sandbox.path, {
        'gspot.toml': buildSandboxSettings([], { rules: true, tables: stringify({ command_check: checks }) }),
        'src/selected.ts': 'selected',
        'src/other.ts': 'other',
    });
    const output = await runGspot(sandbox.path, [
        'check',
        '--only',
        'sandbox/one',
        'src/selected.ts',
        '--only',
        'sandbox/two',
        '--json',
    ]);
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    expect(output.code, output.stdout + output.stderr).toBe(1);
    expect(report.checks.map((check) => check.check)).toStrictEqual(['sandbox/one', 'sandbox/two']);
    for (const check of report.checks)
        expect(check.findings.map((finding) => finding.message)).toStrictEqual(['src/selected.ts']);
});

test.each([false, true])('path arguments narrow project-wide findings (staged: %p)', async (staged) => {
    const tables = stringify({
        command_check: [
            {
                id: 'sandbox/project',
                paths: ['src/**'],
                stage: 'commit',
                command: [
                    ...FAKE_TOOL,
                    '--stdout',
                    'src/selected.ts:demo:here\nsrc/other.ts:demo:elsewhere\n:demo:fileless\nnode_modules/pkg/index.d.ts:demo:installed\n',
                    '--exit',
                    '1',
                ],
                output: { format: 'regex', pattern: '^(?<file>[^:]*):(?<rule>[^:]+):(?<message>.*)$' },
            },
        ],
    });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables }),
        '.gitignore': 'node_modules/\n',
        'src/selected.ts': 'selected',
        'src/other.ts': 'other',
    });
    if (staged) {
        commitAll(sandbox.path);
        await createFileTree(sandbox.path, { 'src/selected.ts': 'changed selected', 'src/other.ts': 'changed other' });
        runGitStep(sandbox.path, ['add', '--', 'src/selected.ts', 'src/other.ts']);
    }
    const flags = staged ? ['--staged'] : [];
    const narrowedOutput = await runGspot(sandbox.path, [
        'check',
        'src/selected.ts',
        '--only',
        'sandbox/project',
        '--json',
        ...flags,
    ]);
    const narrowed = runReportSchema.parse(JSON.parse(narrowedOutput.stdout));
    expect(narrowedOutput.code, narrowedOutput.stdout + narrowedOutput.stderr).toBe(1);
    expect(narrowed.checks[0]?.rerun).toBe(
        `gspot check src/selected.ts --only sandbox/project${staged ? ' --staged' : ''}`,
    );
    expect(narrowed.checks[0]?.findings.map((finding) => finding.message)).toStrictEqual(['here', 'fileless']);
    const projectOutput = await runGspot(sandbox.path, ['check', '--only', 'sandbox/project', '--json', ...flags]);
    const project = runReportSchema.parse(JSON.parse(projectOutput.stdout));
    expect(project.checks[0]?.findings.map((finding) => finding.message)).toStrictEqual([
        'here',
        'elsewhere',
        'fileless',
        'installed',
    ]);
});

test('a named folder keeps the finding of an ignored file in it, and a named file passes without it', async () => {
    const tables = stringify({
        command_check: [
            {
                id: 'sandbox/site',
                paths: ['web/**'],
                stage: 'commit',
                command: [...FAKE_TOOL, '--stdout', 'web/dist/page.html:demo:built\n', '--exit', '1'],
                output: { format: 'regex', pattern: '^(?<file>[^:]*):(?<rule>[^:]+):(?<message>.*)$' },
            },
        ],
    });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables }),
        '.gitignore': 'dist/\n',
        'web/page.ts': 'page',
        'web/dist/page.html': 'built',
    });
    const folderOutput = await runGspot(sandbox.path, ['check', 'web', '--only', 'sandbox/site', '--json']);
    const folder = runReportSchema.parse(JSON.parse(folderOutput.stdout));
    expect(folderOutput.code, folderOutput.stdout + folderOutput.stderr).toBe(1);
    expect(folder.checks[0]?.findings.map(({ file }) => file)).toStrictEqual(['web/dist/page.html']);
    const namedOutput = await runGspot(sandbox.path, ['check', 'web/page.ts', '--only', 'sandbox/site', '--json']);
    const named = runReportSchema.parse(JSON.parse(namedOutput.stdout));
    expect(namedOutput.code, namedOutput.stdout + namedOutput.stderr).toBe(0);
    expect(named.checks[0]).toMatchObject({ status: 'passed', findings: [] });
});

test('rerun resolves a scope from the calling folder', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { scopes: [{ path: 'app', configurations: ['bash'] }] }),
        'app/run.sh': 'cleanup() { printf "unused\\n"; }\n',
        'sub/marker.txt': 'source\n',
    });
    const cwd = join(sandbox.path, 'sub');
    const resultOutput = await runGspot(cwd, ['check', '--only', 'bash/unused-functions', '--json']);
    const result = runReportSchema.parse(JSON.parse(resultOutput.stdout));
    expect(resultOutput.code, resultOutput.stdout + resultOutput.stderr).toBe(1);
    const rerun = result.checks[0]!.rerun!;
    expect(rerun).toBe('gspot check ../app --only bash/unused-functions');
    const repeatedOutput = await runGspot(cwd, [...rerun.split(' ').slice(1), '--json']);
    const repeated = runReportSchema.parse(JSON.parse(repeatedOutput.stdout));
    expect(repeatedOutput.code, repeatedOutput.stdout + repeatedOutput.stderr).toBe(1);
    expect(repeated.checks[0]?.findings).toStrictEqual(result.checks[0]?.findings);
});

test('--staged keeps every stage while --only commit selects only commit checks', async () => {
    const definitions = (['commit', 'push', 'manual'] as const).map((stage) => ({
        id: `sandbox/${stage}`,
        command: FAKE_TOOL,
        paths: ['source.txt'],
        stage,
    }));
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: stringify({ command_check: definitions }) }),
        'source.txt': 'input',
    });

    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'source.txt'), 'staged input');
    runGitStep(sandbox.path, ['add', 'source.txt']);
    const stagedOutput = await runGspot(sandbox.path, [
        'check',
        '--only',
        'sandbox/commit,sandbox/push',
        '--staged',
        '--json',
    ]);
    const staged = runReportSchema.parse(JSON.parse(stagedOutput.stdout));
    expect(stagedOutput.code, stagedOutput.stdout + stagedOutput.stderr).toBe(0);
    expect(staged.checks.map((check) => [check.check, check.status])).toStrictEqual([
        ['sandbox/commit', 'passed'],
        ['sandbox/push', 'passed'],
    ]);
    const checkedOutput = await runGspot(sandbox.path, ['check', '--only', 'commit', '--staged', '--json']);
    const checked = runReportSchema.parse(JSON.parse(checkedOutput.stdout));
    const committed = checked.checks.map((check) => check.check);
    expect(committed).toContain('sandbox/commit');
    expect(committed).not.toContain('sandbox/push');
    expect(committed).not.toContain('sandbox/manual');
    expect(checked.stages).toStrictEqual(['commit']);
    const pushedOutput = await runGspot(sandbox.path, ['check', '--only', 'push', '--json']);
    const pushed = runReportSchema.parse(JSON.parse(pushedOutput.stdout));
    const pushChecks = pushed.checks.map((check) => check.check);
    expect(pushChecks).toContain('sandbox/push');
    expect(pushChecks).not.toContain('sandbox/commit');
    expect(pushed.stages).toStrictEqual(['push']);
});

test('a manual check runs only when --only names it', async () => {
    const files = {
        'gspot.toml': buildSandboxSettings([], {
            tables: stringify({
                command_check: [
                    {
                        id: `sandbox/manual`,
                        command: FAKE_TOOL,
                        paths: ['source.txt'],
                        stage: 'manual',
                    },
                ],
            }),
        }),
        'source.txt': 'input',
    };
    await using sandbox = await createGitSandbox(files);

    const unscopedOutput = await runGspot(sandbox.path, ['check', '--json']);
    const unscoped = runReportSchema.parse(JSON.parse(unscopedOutput.stdout));
    expect(unscoped.checks.map((check) => check.check)).not.toContain('sandbox/manual');
    const namedOutput = await runGspot(sandbox.path, ['check', '--only', 'sandbox/manual', '--json']);
    const named = runReportSchema.parse(JSON.parse(namedOutput.stdout));
    expect(namedOutput.code, namedOutput.stdout + namedOutput.stderr).toBe(0);
    expect(named.checks.map((check) => [check.check, check.status])).toStrictEqual([['sandbox/manual', 'passed']]);
});

test('a scope folder argument runs only the checks of that scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], NAMING_SCOPE_SETTINGS),
        'api/port.js': 'export const helperCommand = 1;\n',
        'web/port.js': 'export const helperCommand = 2;\n',
    });

    const output = await runGspot(sandbox.path, ['check', 'api', '--only', 'naming/identifiers', '--json']);
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    expect(output.code, output.stdout + output.stderr).toBe(1);
    const failed = report.checks.filter((check) => check.status === 'failed');
    expect(failed.map(({ scope, rerun }) => ({ scope, rerun }))).toStrictEqual([
        { scope: 'api', rerun: 'gspot check api --only naming/identifiers' },
    ]);
});

test.each([
    { flags: ['--only', 'commit,python/ruff'], message: '--only commit runs every check of that stage' },
    { flags: ['--only', 'commit', '--hook', 'pre-push'], message: '--only commit cannot run with --hook' },
])('$flags is refused, because a stage takes no other selection', async ({ flags, message }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const result = await runGspot(sandbox.path, ['check', ...flags, '--json']);
    expect(result.code).toBe(2);
    const failure = JSON.parse(result.stdout) as CommandFailureJson;
    expect(failure.error).toBe('arguments');
    expect(failure.message).toContain(message);
});
