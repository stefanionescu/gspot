import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { runGitStep } from '#tests/setup/system/git.ts';
import { writeFile, appendFile } from 'node:fs/promises';
import { createFileTree, type DirectoryJSON } from 'testdirs';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { runGspot, parseRunResult, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { createSqlSandbox, createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SQL_FILES, SQL_FAILURES, SQL_PROVIDER_MOVE, SQL_CASE_DELETION } from '#tests/config/setup/sandboxes.ts';
import { STAGED_FINDINGS, DOCUMENTED_TASK, DOCUMENTED_FILES, STAGED_EDIT_FILES } from '#tests/config/commands/check.ts';

async function checkStagedEdit(path: string, text: string, unstaged: DirectoryJSON = {}) {
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['docs', 'bash'], { level: 'basic' }),
            ...STAGED_EDIT_FILES,
        },
        { commit: true },
    );
    await appendFile(join(sandbox.path, path), text);
    runGitStep(sandbox.path, ['add', path]);
    await createFileTree(sandbox.path, unstaged);
    const result = await runGspot(sandbox.path, [
        'check',
        '--staged',
        '--only',
        'docs/missing-paths,bash/unread-arguments',
        '--json',
    ]);
    return parseRunResult(result);
}

test('staging an unrelated file leaves existing findings out of the report', async () => {
    const { code, report } = await checkStagedEdit('notes.txt', 'second\n');
    expect(code).toBe(0);
    expect(report.checks).toStrictEqual([]);
    expect(report.skippedCount).toStrictEqual({ 'no-files': 2 });
});

test.each([...STAGED_FINDINGS])(
    '$change reports $finding.rule in $finding.file',
    async ({ path, text, unstaged, check, finding }) => {
        const { code, report } = await checkStagedEdit(path, text, unstaged);
        expect(code).toBe(1);
        expect(report.checks).toMatchObject([{ check, scope: '', status: 'failed', findings: [finding] }]);
    },
);

test.each([
    {
        name: 'files named in an unchanged guide',
        files: DOCUMENTED_FILES,
        paths: ['POLICY.md', 'docs/options.json', 'legal/TERMS.md'],
        findings: ['POLICY.md', 'options.json', 'TERMS.md'].map((name) => ({
            file: 'docs/guide.md',
            line: 1,
            rule: 'missing-path',
            message: expect.stringContaining(name) as string,
        })),
    },
    {
        name: 'a mise task named in the README',
        files: DOCUMENTED_TASK,
        paths: ['.mise/tasks/lint'],
        findings: [{ file: 'README.md', line: 3, rule: 'missing-task' }],
    },
])('staging the deletion of $name reports only the broken references', async ({ files, paths, findings }) => {
    await using sandbox = await createGitSandbox(
        {
            'gspot.toml': buildSandboxSettings(['docs', 'bash'], { level: 'basic' }),
            ...files,
        },
        { commit: true },
    );
    runGitStep(sandbox.path, ['rm', ...paths]);
    const result = await runGspot(sandbox.path, ['check', '--staged', '--only', 'docs/missing-paths', '--json']);
    const { code, report } = parseRunResult(result);
    expect(code).toBe(1);
    expect(report.checks).toMatchObject([{ check: 'docs/missing-paths', scope: '', status: 'failed', findings }]);
});

test.each([...SQL_FAILURES])(
    'a repair outside the index cannot hide a staged $check failure',
    async ({ check, file, text, line, column, rule }) => {
        await using sandbox = await createSqlSandbox();
        const command = ['check', '--staged', '--only', check, '--json'];
        const path = join(sandbox.path, file);
        await writeFile(path, text);
        runGitStep(sandbox.path, ['add', file]);
        await writeFile(path, SQL_FILES[file]);
        const failed = parseRunResult(await runGspot(sandbox.path, command));
        expect(failed.code).toBe(1);
        expect(failed.report.checks).toMatchObject([
            { check, scope: '', status: 'failed', findings: [{ file, line, column, rule }] },
        ]);
        await appendFile(path, '\n');
        runGitStep(sandbox.path, ['add', file]);
        await writeFile(path, text);
        const passed = parsePassingReport(await runGspot(sandbox.path, command));
        expect(passed.checks).toMatchObject([{ check, scope: '', status: 'passed', findings: [] }]);
    },
);

test.each([SQL_PROVIDER_MOVE, SQL_CASE_DELETION])(
    '$check reports $finding.rule after $change in the index',
    async ({ check, commandArguments, path, finding, site }) => {
        await using sandbox = await createSqlSandbox();
        runGitStep(sandbox.path, [...commandArguments]);
        await writeFile(join(sandbox.path, path), SQL_FILES[path]);
        const failed = parseRunResult(await runGspot(sandbox.path, ['check', '--staged', '--only', check, '--json']));
        expect(failed.code).toBe(1);
        expect(failed.report.checks).toMatchObject([{ check, scope: '', status: 'failed', findings: [finding] }]);
        expect(failed.report.checks[0]!.findings[0]!.message).toContain(site);
    },
);
