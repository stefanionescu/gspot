import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { SWIFT_CHECK } from '#tests/config/e2e.ts';
import type { GspotProject } from '#tests/types/setup.ts';
import { stat, readFile, writeFile } from 'node:fs/promises';
import { runGspotInit } from '#tests/setup/sandboxes/create.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { createGspotProject } from '#tests/setup/sandboxes/projects/gspot.ts';
import { parseRunResult, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { assertCheckSample, runCheckOnChanges } from '#tests/setup/cli/samples.ts';

import {
    SQL_CASE,
    SQL_FILES,
    SQL_SETUP,
    SQL_PROJECT,
    SQL_FAILURES,
    SQL_SETTINGS,
    SQL_PROVIDER,
    SQL_CONSUMER,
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

async function checkReadOnly(cli: GspotProject['offline'], root: string, args: string[]) {
    const before = await readSqlFiles(root);
    const result = await cli.run(root, ['check', ...args, '--json']);
    expect(await readSqlFiles(root)).toStrictEqual(before);
    return parseRunResult(result);
}

test('init replaces formatter files, keeps authored notes and CLAUDE.md, and check reports findings until each fix', async () => {
    await using sandbox = await createGspotProject();
    const { root } = sandbox;
    const files = {
        '.editorconfig': `root = true
[*]
indent_size = 2
[*.json]
indent_size = 4
`,
        'prettier.config.mjs':
            'console.log("formatter stdout"); console.error("formatter stderr"); export default { semi: false };\n',
        'source.js': 'const greeting="hello";',
        'broken.sh': 'if then\n',
        'authored.txt': 'Preserve this authored file.\n',
        'AGENTS.md': '# Team notes\n',
        'CLAUDE.md': `# Claude notes

Run the tests.
`,
    } as const;
    await createFileTree(root, files);
    commitAll(root);
    const initialized = await runGspotInit(sandbox.online, {
        configurations: ['bash', 'javascript', 'markdown', 'swift'],
    });
    expect(initialized.stdout + initialized.stderr).not.toContain('formatter std');
    expect(await readFile(join(root, 'prettier.config.mjs'), 'utf8')).not.toBe(files['prettier.config.mjs']);
    expect(await readFile(join(root, 'AGENTS.md'), 'utf8')).toStartWith(files['AGENTS.md']);
    expect({
        claude: await readFile(join(root, 'CLAUDE.md'), 'utf8'),
        authored: await readFile(join(root, 'authored.txt'), 'utf8'),
    }).toStrictEqual({ claude: files['CLAUDE.md'], authored: files['authored.txt'] });
    const command = ['check', '--only', 'bash/shellcheck,format/prettier', '--json'];
    const checked = await sandbox.offline.run(root, command);
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    const { checks } = parseRunResult(checked).report;
    expect(checks.map(({ check, status }) => ({ check, status }))).toStrictEqual(
        ['bash/shellcheck', 'format/prettier'].map((check) => ({ check, status: 'failed' })),
    );
    expect(new Set(checks[0]!.findings.map(({ file }) => file))).toStrictEqual(new Set(['broken.sh']));
    expect(checks[1]!.findings.map(({ file }) => file)).toContain('source.js');
    await writeFile(join(root, 'source.js'), "const greeting = 'hello'\n");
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

test('the installed offline CLI distinguishes three broken dependency inputs from their repairs', async () => {
    await using project = await createGspotProject();
    const { root, offline } = project;
    const broken = Object.fromEntries(SQL_FAILURES.map(({ file, text }) => [file, text]));
    const checks = SQL_FAILURES.map(({ check }) => check);
    const command = ['check', '--only', checks.join(','), '--json'];
    await createFileTree(root, {
        'gspot.toml': buildSandboxSettings(['supabase'], { level: 'all', tables: SQL_SETTINGS }),
        '.gitignore': 'node_modules/\n',
        ...SQL_FILES,
        ...broken,
    });
    commitAll(root);
    const failed = parseRunResult(await offline.run(root, command));
    expect([failed.code, failed.report.exitCode]).toStrictEqual([1, 1]);
    expect(failed.report.checks).toMatchObject(
        SQL_FAILURES.map(({ check, file, line, column, rule }) => ({
            check,
            status: 'failed',
            scope: '',
            findings: [{ check, file, line, column, rule, fixable: false }],
        })),
    );
    await createFileTree(root, SQL_FILES);
    const passed = parsePassingReport(await offline.run(root, command));
    expect(passed.checks).toMatchObject(checks.map((check) => ({ check, scope: '', status: 'passed', findings: [] })));
});

test.each(['broken', 'repaired'])(
    'the installed CLI checks a %s index even when the working file differs',
    async (staged) => {
        await using project = await createGspotProject();
        const settings = buildSandboxSettings(['supabase'], { level: 'all', tables: SQL_SETTINGS });
        const isBroken = staged === 'broken';
        await using sandbox = await createGitSandbox({ 'gspot.toml': settings, ...SQL_FILES }, { commit: true });
        const root = sandbox.path;
        for (const { file, text, check, rule, line, column } of SQL_FAILURES) {
            const path = join(root, file);
            const repaired = `${SQL_FILES[file]}\n`;
            await writeFile(path, isBroken ? text : repaired);
            runGitStep(root, ['add', file]);
            await writeFile(path, isBroken ? repaired : text);
            const checked = await checkReadOnly(project.offline, root, ['--staged', '--only', check]);
            const failure = { check, scope: '', status: 'failed', findings: [{ file, rule, line, column }] };
            if (isBroken) {
                expect(checked.code).toBe(1);
                expect(checked.report.checks).toMatchObject([failure]);
                continue;
            }
            expect(checked.code).toBe(0);
            expect(checked.report.checks).toMatchObject([{ check, scope: '', status: 'passed', findings: [] }]);
            const fixed = await checkReadOnly(project.offline, root, ['--fix', '--only', check]);
            expect(fixed.code).toBe(1);
            expect(fixed.report.fixes).toStrictEqual({ changed: [], results: [], broken: [], conflicted: [] });
            expect(fixed.report.checks).toMatchObject([failure]);
        }
    },
);

test.each(['move', 'delete'])('a staged %s leaves unchanged callers visible to the installed CLI', async (action) => {
    await using project = await createGspotProject();
    const settings = buildSandboxSettings(['supabase'], { level: 'all', tables: SQL_SETTINGS });
    const moved = 'supabase/migrations/3_provider.sql';
    await using sandbox = await createGitSandbox({ 'gspot.toml': settings, ...SQL_FILES }, { commit: true });
    const root = sandbox.path;
    if (action === 'move') {
        runGitStep(root, ['mv', SQL_PROVIDER, moved]);
        await writeFile(join(root, SQL_PROVIDER), SQL_FILES[SQL_PROVIDER]);
    } else runGitStep(root, ['rm', '--cached', SQL_PROVIDER, SQL_CASE]);
    const checks = SQL_FAILURES.map(({ check }) => check);
    const checked = await checkReadOnly(project.offline, root, ['--staged', '--only', checks.join(',')]);
    expect(checked.code).toBe(1);
    const isDeletion = action === 'delete';
    const dependentStatus = isDeletion ? 'failed' : 'passed';
    expect(checked.report.checks).toMatchObject([
        {
            check: checks[0],
            scope: '',
            status: 'failed',
            findings: [{ file: SQL_CONSUMER, rule: isDeletion ? 'missing-object' : 'late-object' }],
        },
        {
            check: checks[1],
            scope: '',
            status: dependentStatus,
            findings: isDeletion ? [{ file: SQL_SETUP, rule: 'invalid-include' }] : [],
        },
        {
            check: checks[2],
            scope: '',
            status: dependentStatus,
            findings: isDeletion ? [{ file: SQL_PROJECT, rule: 'hook-target' }] : [],
        },
    ]);
    if (!isDeletion) expect(checked.report.checks[0]!.findings[0]!.message).toContain(`${moved}:4:1`);
});
