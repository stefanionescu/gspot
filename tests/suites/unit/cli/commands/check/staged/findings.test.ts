import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { rm, writeFile, appendFile } from 'node:fs/promises';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { SQL_FILES, SQL_FAILURES } from '#tests/config/setup/sandboxes.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { runGspot, parseRunResult, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { createSqlSandbox, createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

import {
    DOCUMENTED_FILES,
    STAGED_SQL_CHANGES,
    UNREAD_ARGUMENT_SCRIPTS,
    STAGED_FINDINGS,
} from '#tests/config/commands/check.ts';

test('staging an unrelated file leaves existing findings out of the report', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs', 'bash'], { level: 'basic' }),
        'README.md': '# Example\n\nRead `src/missing.ts`.\n',
        'notes.txt': 'first\n',
        ...UNREAD_ARGUMENT_SCRIPTS,
    });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'notes.txt'), 'second\n');
    runGitStep(sandbox.path, ['add', 'notes.txt']);
    const result = await runGspot(sandbox.path, ['check', '--staged', '--only', 'docs/missing-paths,bash/unread-arguments', '--json']);
    const { code, report } = parseRunResult(result);
    expect(code).toBe(0);
    expect(report.checks).toStrictEqual([]);
    expect(report.skippedCount).toStrictEqual({ 'no-files': 2 });
});

test.each([...STAGED_FINDINGS])('$change reports $finding.rule in $finding.file', async ({ path, text, unstaged, check, finding }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs', 'bash'], { level: 'basic' }),
        'README.md': '# Example\n\nRead `src/missing.ts`.\n',
        ...UNREAD_ARGUMENT_SCRIPTS,
    });
    commitAll(sandbox.path);
    await appendFile(join(sandbox.path, path), text);
    runGitStep(sandbox.path, ['add', path]);
    await createFileTree(sandbox.path, unstaged);
    const result = await runGspot(sandbox.path, ['check', '--staged', '--only', 'docs/missing-paths,bash/unread-arguments', '--json']);
    const { code, report } = parseRunResult(result);
    expect(code).toBe(1);
    expect(report.checks).toMatchObject([{ check, scope: '', status: 'failed', findings: [finding] }]);
});

test('staged deletions report bare file names in an unchanged guide and leave unrelated references alone', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs']),
        ...DOCUMENTED_FILES,
    });
    commitAll(sandbox.path);
    runGitStep(sandbox.path, ['rm', 'POLICY.md', 'docs/options.json', 'legal/TERMS.md']);
    const result = await runGspot(sandbox.path, ['check', '--staged', '--only', 'docs/missing-paths', '--json']);
    const { code, report } = parseRunResult(result);
    expect(code).toBe(1);
    expect(report.checks).toMatchObject([
        {
            check: 'docs/missing-paths',
            status: 'failed',
            findings: ['POLICY.md', 'options.json', 'TERMS.md'].map((name) => ({
                file: 'docs/guide.md',
                line: 1,
                rule: 'missing-path',
                message: expect.stringContaining(name) as string,
            })),
        },
    ]);
});

test('a staged deletion of .mise/tasks/lint reports the document that names its task', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['docs', 'bash'], { level: 'basic' }),
        'README.md': '# Example\n\nRun `mise run lint`.\n',
        'mise.toml': '[tasks.test]\nrun = "true"\n',
        '.mise/tasks/lint': '#!/usr/bin/env bash\n',
    });
    commitAll(sandbox.path);
    await rm(join(sandbox.path, '.mise/tasks/lint'));
    runGitStep(sandbox.path, ['add', '.mise/tasks/lint']);
    const result = await runGspot(sandbox.path, ['check', '--staged', '--only', 'docs/missing-paths', '--json']);
    const { code, report } = parseRunResult(result);
    expect(code).toBe(1);
    expect(report.checks).toMatchObject([{
        check: 'docs/missing-paths',
        status: 'failed',
        findings: [{ file: 'README.md', line: 3, rule: 'missing-task' }],
    }]);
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

test.each([...STAGED_SQL_CHANGES])(
    '$change keeps the unchanged staged caller visible to $check',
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
