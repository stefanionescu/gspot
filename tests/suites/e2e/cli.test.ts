import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import type { GspotProject } from '#tests/types/setup.ts';
import { stat, readFile, writeFile } from 'node:fs/promises';
import { runGspotInit } from '#tests/setup/sandboxes/create.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createSqlSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { createGspotProject } from '#tests/setup/sandboxes/projects/gspot.ts';
import { parseRunResult, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';

import {
    SWIFT_CHECK,
    SQL_CHECK_LIST,
    BROKEN_SQL_FILES,
    FAILED_SQL_CHECKS,
    PASSED_SQL_CHECKS,
    REPAIRED_SQL_FILES,
    AUTHORED_PROJECT_FILES,
} from '#tests/config/e2e.ts';
import {
    SQL_CASE,
    SQL_FILES,
    SQL_SETTINGS,
    SQL_PROVIDER,
    SQL_CONSUMER,
    SQL_CASE_DELETION,
    SQL_PROVIDER_MOVE,
    SUPABASE_CONFIG_PATH,
} from '#tests/config/setup/sandboxes.ts';

async function readSqlFiles(root: string) {
    const paths = runGitStep(root, ['ls-files', '--cached', '--others', '--exclude-standard', '-z'])
        .split('\0')
        .filter(Boolean);
    const files = await Promise.all(
        paths.map(async (path) => {
            const absolute = join(root, path);
            const { mode } = await stat(absolute);
            return { path, mode, contents: await readFile(absolute, 'base64') };
        }),
    );
    return { index: runGitStep(root, ['ls-files', '--stage']), files };
}

async function checkReadOnly(cli: GspotProject['offline'], root: string, commandArguments: string[]) {
    const before = await readSqlFiles(root);
    const result = await cli.run(root, ['check', ...commandArguments, '--json']);
    expect(await readSqlFiles(root)).toStrictEqual(before);
    return parseRunResult(result);
}

test('init replaces formatter files, keeps authored notes and CLAUDE.md, and check reports findings until each fix', async () => {
    await using sandbox = await createGspotProject();
    const { root } = sandbox;
    await createFileTree(root, AUTHORED_PROJECT_FILES);
    commitAll(root);
    const initialized = await runGspotInit(sandbox.online, {
        configurations: ['bash', 'javascript', 'markdown', 'swift'],
    });
    expect(initialized.stdout + initialized.stderr).not.toContain('formatter std');
    expect(await readFile(join(root, 'prettier.config.mjs'), 'utf8')).not.toBe(
        AUTHORED_PROJECT_FILES['prettier.config.mjs'],
    );
    expect(await readFile(join(root, 'AGENTS.md'), 'utf8')).toStartWith(AUTHORED_PROJECT_FILES['AGENTS.md']);
    expect({
        claude: await readFile(join(root, 'CLAUDE.md'), 'utf8'),
        authored: await readFile(join(root, 'authored.txt'), 'utf8'),
    }).toStrictEqual({ claude: AUTHORED_PROJECT_FILES['CLAUDE.md'], authored: AUTHORED_PROJECT_FILES['authored.txt'] });
    const command = ['check', '--only', 'bash/shellcheck,format/prettier', '--json'];
    const checked = await sandbox.offline.run(root, command);
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    const { checks } = parseRunResult(checked).report;
    expect(checks.map(({ check, status }) => ({ check, status }))).toStrictEqual(
        ['bash/shellcheck', 'format/prettier'].map((check) => ({ check, status: 'failed' })),
    );
    expect(new Set(checks[0]!.findings.map(({ file }) => file))).toStrictEqual(new Set(['broken.sh']));
    const unformatted = checks[1]!.findings.map(({ file }) => file);
    expect(unformatted).toContain('source.js');
    const fixed = parsePassingReport(
        await sandbox.offline.run(root, ['check', '--only', 'format/prettier', '--fix', '--json']),
    );
    expect(fixed.checks).toMatchObject([{ check: 'format/prettier', scope: '' }]);
    expect(new Set(fixed.fixes?.changed)).toStrictEqual(new Set(unformatted));
    await writeFile(join(root, 'broken.sh'), 'echo example\n');
    const corrected = await sandbox.offline.run(root, command);
    expect(parsePassingReport(corrected).checks).toMatchObject([
        { check: 'bash/shellcheck', scope: '', fileCount: 1 },
        { check: 'format/prettier', scope: '' },
    ]);
    const level = await sandbox.online.run(root, ['set', 'level', 'all']);
    expect(level.code, level.stdout + level.stderr).toBe(0);
    await assertCheckSample(sandbox.offline, SWIFT_CHECK, runCheckOnChanges);
});

test('the installed CLI reports broken SQL dependencies in a commit and accepts their repairs on disk', async () => {
    await using project = await createGspotProject();
    const { root, offline } = project;
    const command = ['check', '--only', SQL_CHECK_LIST, '--json'];
    await createFileTree(root, {
        'gspot.toml': buildSandboxSettings(['supabase'], { level: 'all', tables: SQL_SETTINGS }),
        '.gitignore': 'node_modules/\n',
        ...SQL_FILES,
        ...BROKEN_SQL_FILES,
    });
    commitAll(root);
    const failed = parseRunResult(await offline.run(root, command));
    expect(failed.code).toBe(1);
    expect(failed.report.checks).toMatchObject(FAILED_SQL_CHECKS);
    await createFileTree(root, SQL_FILES);
    const passed = parsePassingReport(await offline.run(root, command));
    expect(passed.checks).toMatchObject(PASSED_SQL_CHECKS);
});

test('the installed CLI checks the index with --staged and leaves unfixable SQL errors on disk with --fix', async () => {
    await using project = await createGspotProject();
    await using sandbox = await createSqlSandbox();
    const root = sandbox.path;
    const paths = Object.keys(BROKEN_SQL_FILES);
    const staged = ['--staged', '--only', SQL_CHECK_LIST];
    await createFileTree(root, BROKEN_SQL_FILES);
    runGitStep(root, ['add', ...paths]);
    await createFileTree(root, REPAIRED_SQL_FILES);
    const failed = await checkReadOnly(project.offline, root, staged);
    expect(failed.code).toBe(1);
    expect(failed.report.checks).toMatchObject(FAILED_SQL_CHECKS);

    runGitStep(root, ['add', ...paths]);
    await createFileTree(root, BROKEN_SQL_FILES);
    const passed = await checkReadOnly(project.offline, root, staged);
    expect(passed.code).toBe(0);
    expect(passed.report.checks).toMatchObject(PASSED_SQL_CHECKS);

    const fixed = await checkReadOnly(project.offline, root, ['--fix', '--only', SQL_CHECK_LIST]);
    expect(fixed.code).toBe(1);
    expect(fixed.report.fixes).toStrictEqual({ changed: [], results: [], broken: [], conflicted: [] });
    expect(fixed.report.checks).toMatchObject(FAILED_SQL_CHECKS);
});

test.each([
    {
        change: SQL_PROVIDER_MOVE.change,
        command: SQL_PROVIDER_MOVE.commandArguments,
        restored: { [SQL_PROVIDER]: SQL_FILES[SQL_PROVIDER] },
        checks: [
            {
                check: SQL_PROVIDER_MOVE.check,
                scope: '',
                status: 'failed',
                findings: [
                    {
                        ...SQL_PROVIDER_MOVE.finding,
                        message: expect.stringContaining(SQL_PROVIDER_MOVE.site) as string,
                    },
                ],
            },
            ...PASSED_SQL_CHECKS.slice(1),
        ],
    },
    {
        change: 'deleting a provider and a test include',
        command: ['rm', '--cached', SQL_PROVIDER, SQL_CASE],
        restored: {},
        checks: [
            {
                check: 'postgres/migration-dependencies',
                scope: '',
                status: 'failed',
                findings: [{ file: SQL_CONSUMER, rule: 'missing-object', line: 1, column: 8 }],
            },
            {
                check: SQL_CASE_DELETION.check,
                scope: '',
                status: 'failed',
                findings: [SQL_CASE_DELETION.finding],
            },
            {
                check: 'supabase/hook-dependencies',
                scope: '',
                status: 'failed',
                findings: [{ file: SUPABASE_CONFIG_PATH, rule: 'hook-target', line: 3, column: 1 }],
            },
        ],
    },
])('the installed CLI reports unchanged callers after $change in the index', async ({ command, restored, checks }) => {
    await using project = await createGspotProject();
    await using sandbox = await createSqlSandbox();
    runGitStep(sandbox.path, [...command]);
    await createFileTree(sandbox.path, restored);
    const result = await checkReadOnly(project.offline, sandbox.path, ['--staged', '--only', SQL_CHECK_LIST]);
    expect(result.code).toBe(1);
    expect(result.report.checks).toMatchObject(checks);
});
