import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { FAKE_TOOL } from '#tests/setup/system/programs.ts';
import type { CommandFailureJson } from '#cli/types/system.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { runGspot, parseRunResult } from '#tests/setup/cli/commands.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { REPORTING_CHECK, buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { PROJECT_FINDINGS, NAMING_SCOPE_SETTINGS } from '#tests/config/commands/check.ts';

test.each([
    {
        flags: ['src/selected.ts', 'docs', '--only', 'sandbox/one,sandbox/two'],
        files: ['docs/guide.md', 'src/selected.ts'],
    },
    { flags: ['--only', 'sandbox/one', 'src/selected.ts', '--only', 'sandbox/two'], files: ['src/selected.ts'] },
])('check $flags runs each selected check once per selected file', async ({ flags, files }) => {
    const checks = ['one', 'two', 'three'].map((name) => ({
        ...REPORTING_CHECK,
        id: `sandbox/${name}`,
        paths: ['src/**', 'docs/**'],
    }));
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, tables: stringify({ command_check: checks }) }),
        'src/selected.ts': 'selected',
        'src/other.ts': 'other',
        'docs/guide.md': '# Guide\n',
    });
    const result = await runGspot(sandbox.path, ['check', ...flags, '--json']);
    const { code, report } = parseRunResult(result);
    expect(code).toBe(1);
    expect(report.checks).toMatchObject(
        ['sandbox/one', 'sandbox/two'].map((check) => ({
            check,
            status: 'failed',
            fileCount: files.length,
            findings: files.map((message) => ({ message })),
        })),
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

test.each([false, true])(
    'a file argument keeps its own findings and fileless findings (staged: %p)',
    async (staged) => {
        const tables = stringify({
            command_check: [
                {
                    id: 'sandbox/project',
                    paths: ['src/**'],
                    stage: 'commit',
                    command: [...FAKE_TOOL, '--stdout', PROJECT_FINDINGS.output, '--exit', '1'],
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
            await createFileTree(sandbox.path, {
                'src/selected.ts': 'changed selected',
                'src/other.ts': 'changed other',
            });
            runGitStep(sandbox.path, ['add', '--', 'src/selected.ts', 'src/other.ts']);
        }
        const flags = staged ? ['--staged'] : [];
        const args = ['--only', 'sandbox/project', '--json', ...flags];
        const selected = parseRunResult(await runGspot(sandbox.path, ['check', 'src/selected.ts', ...args]));
        expect(selected.code, selected.stderr).toBe(1);
        expect(selected.report.checks).toMatchObject([
            {
                check: 'sandbox/project',
                status: 'failed',
                rerun: `gspot check src/selected.ts --only sandbox/project${staged ? ' --staged' : ''}`,
                findings: [{ file: 'src/selected.ts', rule: 'demo', message: 'here' }, { message: 'fileless' }],
            },
        ]);
        const project = parseRunResult(await runGspot(sandbox.path, ['check', ...args]));
        expect(project.code).toBe(1);
        expect(project.report.checks).toMatchObject([
            {
                check: 'sandbox/project',
                status: 'failed',
                findings: PROJECT_FINDINGS.findings,
            },
        ]);
    },
);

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
    const folder = parseRunResult(folderOutput).report;
    expect(folderOutput.code, folderOutput.stdout + folderOutput.stderr).toBe(1);
    expect(folder.checks[0]?.findings.map(({ file }) => file)).toStrictEqual(['web/dist/page.html']);
    const namedOutput = await runGspot(sandbox.path, ['check', 'web/page.ts', '--only', 'sandbox/site', '--json']);
    const named = parseRunResult(namedOutput).report;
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
    const result = parseRunResult(resultOutput).report;
    expect(resultOutput.code, resultOutput.stdout + resultOutput.stderr).toBe(1);
    expect(result.checks).toMatchObject([
        {
            check: 'bash/unused-functions',
            scope: 'app',
            status: 'failed',
            findings: [{ file: 'app/run.sh', line: 1, rule: 'never-called' }],
        },
    ]);
    const rerun = result.checks[0]!.rerun!;
    expect(rerun).toBe('gspot check ../app --only bash/unused-functions');
    const repeatedOutput = await runGspot(cwd, [...rerun.split(' ').slice(1), '--json']);
    const repeated = parseRunResult(repeatedOutput).report;
    expect(repeatedOutput.code, repeatedOutput.stdout + repeatedOutput.stderr).toBe(1);
    expect(repeated.checks).toMatchObject([
        { check: 'bash/unused-functions', scope: 'app', status: 'failed', findings: result.checks[0]!.findings },
    ]);
});

test('--only selects a stage or a named check and manual checks require an explicit name', async () => {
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
    const staged = parseRunResult(stagedOutput).report;
    expect(stagedOutput.code, stagedOutput.stdout + stagedOutput.stderr).toBe(0);
    expect(staged.checks.map(({ check, status }) => [check, status])).toStrictEqual([
        ['sandbox/commit', 'passed'],
        ['sandbox/push', 'passed'],
    ]);
    const checkedOutput = await runGspot(sandbox.path, ['check', '--only', 'commit', '--staged', '--json']);
    const checked = parseRunResult(checkedOutput).report;
    expect(checked.checks.filter(({ check }) => check.startsWith('sandbox/'))).toMatchObject([
        { check: 'sandbox/commit', status: 'passed' },
    ]);
    expect(checked.stages).toStrictEqual(['commit']);
    const pushedOutput = await runGspot(sandbox.path, ['check', '--only', 'push', '--json']);
    const pushed = parseRunResult(pushedOutput).report;
    expect(pushed.checks.filter(({ check }) => check.startsWith('sandbox/'))).toMatchObject([
        { check: 'sandbox/push', status: 'passed' },
    ]);
    expect(pushed.stages).toStrictEqual(['push']);
    const unscopedOutput = await runGspot(sandbox.path, ['check', '--json']);
    const unscoped = parseRunResult(unscopedOutput).report;
    expect(unscoped.checks.filter(({ check }) => check.startsWith('sandbox/'))).toMatchObject([
        { check: 'sandbox/commit', status: 'passed' },
        { check: 'sandbox/push', status: 'passed' },
    ]);
    const namedOutput = await runGspot(sandbox.path, ['check', '--only', 'sandbox/manual', '--json']);
    const named = parseRunResult(namedOutput).report;
    expect(namedOutput.code, namedOutput.stdout + namedOutput.stderr).toBe(0);
    expect(named.checks.map(({ check, status }) => [check, status])).toStrictEqual([['sandbox/manual', 'passed']]);
});

test('a scope folder argument runs only the checks of that scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], NAMING_SCOPE_SETTINGS),
        'api/port.js': 'export const helperCommand = 1;\n',
        'web/port.js': 'export const helperCommand = 2;\n',
    });

    const result = await runGspot(sandbox.path, ['check', 'api', '--only', 'naming/identifiers', '--json']);
    const report = parseRunResult(result).report;
    expect(result.code, result.stdout + result.stderr).toBe(1);
    expect(report.checks).toMatchObject([
        {
            check: 'naming/identifiers',
            status: 'failed',
            scope: 'api',
            rerun: 'gspot check api --only naming/identifiers',
            findings: [{ file: 'api/port.js' }],
        },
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
