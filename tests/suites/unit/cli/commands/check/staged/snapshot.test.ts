import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { GSPOT_FOLDER } from '#cli/config/system.ts';
import { openSession } from '#cli/engine/session.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { runGitStep } from '#tests/setup/system/git.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { createFileTree, type TestdirResult } from 'testdirs';
import { DEPENDENCY_REVISION_NOTE } from '#cli/config/engine.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { BROKEN_IF_SCRIPT } from '#tests/config/setup/languages.ts';
import { REPOSITORY_ROOT } from '#tests/setup/runner/run-folder.ts';
import { fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import { getManifestTarget } from '#tests/setup/cli/generated-files.ts';
import { rmSync, existsSync, mkdtempSync, writeFileSync } from 'node:fs';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { stat, chmod, mkdir, unlink, readFile, writeFile } from 'node:fs/promises';
import { BASH_SYNTAX_CHECK, buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { NOTES_MARKDOWN, UPPERCASE_NOTES_MARKDOWN } from '#tests/config/commands/check.ts';

const SCRIPT_SPACES = 'script with spaces.sh';

async function createCaseClashingSandbox(): Promise<TestdirResult> {
    const sandbox = await createGitSandbox({});
    try {
        const check = {
            command: [process.execPath, join(REPOSITORY_ROOT, 'tests/setup/programs/checks/contents.ts'), '{files}'],
            output: { format: 'json', fields: { file: 'file', message: 'message' } },
            paths: ['docs/**'],
            stage: 'commit',
        };
        await createFileTree(sandbox.path, {
            'gspot.toml': buildSandboxSettings([], {
                tables: stringify({ command_check: [{ id: 'sandbox/report', ...check }] }),
            }),
            'docs/guide.md': '# Guide\n',
        });
        runGitStep(sandbox.path, ['add', '-A']);
        runGitStep(sandbox.path, ['commit', '-qm', 'base']);
        for (const [path, text] of [
            ['docs/Notes.md', NOTES_MARKDOWN],
            ['docs/NOTES.md', UPPERCASE_NOTES_MARKDOWN],
        ]) {
            await writeFile(join(sandbox.path, '.git', 'staged-blob'), text!);
            const hash = runGitStep(sandbox.path, ['hash-object', '-w', '.git/staged-blob']);
            runGitStep(sandbox.path, ['update-index', '--add', '--cacheinfo', `100644,${hash},${path!}`]);
        }
        return sandbox;
    } catch (error) {
        await sandbox[Symbol.asyncDispose]();
        throw error;
    }
}

function isCaseFolding(): boolean {
    const root = mkdtempSync(join(tmpdir(), 'gspot-case-'));
    try {
        writeFileSync(join(root, 'case-probe'), 'Probe.');
        return existsSync(join(root, 'CASE-PROBE'));
    } finally {
        rmSync(root, { recursive: true });
    }
}

test('a staged check reads index bytes and file modes, converts no line endings, and writes nothing into the working tree', async () => {
    await using sandbox = await createGitSandbox({});
    const command = [
        process.execPath,
        join(REPOSITORY_ROOT, 'tests/setup/programs/checks/staged.ts'),
        '--file',
        'payload.dat',
        '--bytes',
        'ff0a00',
        '--executable',
        'task.sh',
        '--write',
        '{root}/created.txt=snapshot output',
    ];
    await createFileTree(sandbox.path, {
        '.gitattributes': 'payload.dat text eol=crlf\n',
        'payload.dat': Buffer.from([255, 10, 0]),
        'task.sh': '#!/bin/sh\nexit 0\n',
        'gspot.toml': buildSandboxSettings([], {
            rules: true,
            tables: stringify({
                command_check: [
                    { id: 'project/index-bytes', command, paths: ['payload.dat', 'task.sh'], stage: 'commit' },
                ],
            }),
        }),
    });
    await chmod(join(sandbox.path, 'task.sh'), 0o755);
    runGitStep(sandbox.path, ['add', '-A']);
    await writeFile(join(sandbox.path, 'payload.dat'), Buffer.from([0, 1, 2]));
    await chmod(join(sandbox.path, 'task.sh'), 0o644);
    const { mode } = await stat(join(sandbox.path, 'task.sh'));
    const output = await runGspot(sandbox.path, [
        'check',
        '--staged',
        '--only',
        'project/index-bytes',
        '--json',
        '--verbose',
    ]);
    const result = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.report.checks[0]?.status).toBe('passed');
    expect(result.report.checks[0]?.command).toStrictEqual(
        command.map((argument) => argument.replace('{root}', () => sandbox.path)),
    );
    expect(await readFile(join(sandbox.path, 'payload.dat'))).toStrictEqual(Buffer.from([0, 1, 2]));
    const attributes = await stat(join(sandbox.path, 'task.sh'));
    expect(attributes.mode).toBe(mode);
    expect(existsSync(join(sandbox.path, 'created.txt'))).toBe(false);
});

test('a staged check with unstaged work reuses the locked dependencies and isolates source edits', async () => {
    await using sandbox = await createGitSandbox({});
    const packageJson = {
        name: 'snapshot-project',
        private: true,
        type: 'module',
        dependencies: { dependency: '1.0.0' },
    };
    const lockfile = JSON.stringify({
        name: packageJson.name,
        lockfileVersion: 3,
        packages: { '': packageJson, 'node_modules/dependency': { version: '1.0.0' } },
    });
    const command = [
        process.execPath,
        join(REPOSITORY_ROOT, 'tests/setup/programs/checks/dependency.ts'),
        '--name',
        'dependency',
        '--write',
        'source.txt=snapshot output',
    ];
    await createFileTree(sandbox.path, {
        '.gitignore': `${GSPOT_FOLDER}/\nnode_modules/\n`,
        'package.json': JSON.stringify(packageJson),
        'package-lock.json': lockfile,
        'node_modules/dependency/package.json':
            '{"name":"dependency","version":"1.0.0","type":"module","exports":"./index.js"}',
        'node_modules/dependency/index.js': 'export const isPassing = true;\n',
        'node_modules/dependency/stamp.txt': 'authored dependency data',
        'source.txt': 'authored input',
        'gspot.toml': buildSandboxSettings([], {
            rules: true,
            tables: stringify({
                command_check: [{ id: 'project/dependencies', command, paths: ['source.txt'], stage: 'commit' }],
            }),
        }),
    });
    runGitStep(sandbox.path, ['add', '-A']);
    await writeFile(join(sandbox.path, 'source.txt'), 'unstaged edit');
    const commandArguments = ['check', '--staged', '--only', 'project/dependencies', '--json'];
    const first = await runGspot(sandbox.path, commandArguments);
    expect(first.code, first.stdout + first.stderr).toBe(0);
    expect(await readFile(join(sandbox.path, 'node_modules/dependency/stamp.txt'), 'utf8')).toBe(
        'authored dependency data',
    );
    expect(await readFile(join(sandbox.path, 'source.txt'), 'utf8')).toBe('unstaged edit');
});

test('a staged check keeps each Python scope config and reports the installed dependency note for an unstaged pyproject.toml change', async () => {
    await using sandbox = await createGitSandbox({});
    const project = '[project]\nname = "example"\nversion = "0.0.0"\n';
    await createFileTree(sandbox.path, {
        'gspot.toml': buildSandboxSettings(['python'], {
            level: 'all',
            scopes: [{ path: 'child', configurations: ['python'] }],
        }),
        'pyproject.toml': project,
        'main.py': 'value = 1\n',
        'child/pyproject.toml': project,
        'child/main.py': 'value = 2\n',
    });
    for (const scope of ['', 'child']) await mkdir(join(sandbox.path, scope, '.venv'));
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    runGitStep(sandbox.path, ['add', '-A']);
    const previous = await readFile(join(sandbox.path, getManifestTarget('python', 'basedpyright.json')));
    const commandArguments = ['check', '--staged', '--only', 'gspot/generated-files', '--json'];
    const checkedOutput = await runGspot(sandbox.path, commandArguments);
    const checked = { ...checkedOutput, report: runReportSchema.parse(JSON.parse(checkedOutput.stdout)) };
    expect(checked.code, checked.stdout + checked.stderr).toBe(1);
    const contents = await readFile(join(sandbox.path, getManifestTarget('python', 'basedpyright.json')));
    expect(contents).toStrictEqual(previous);
    await writeFile(join(sandbox.path, 'child/pyproject.toml'), `${project}# Unstaged project change.\n`);
    const rerunOutput = await runGspot(sandbox.path, commandArguments);
    const rerun = { ...rerunOutput, report: runReportSchema.parse(JSON.parse(rerunOutput.stdout)) };
    expect(rerun.code, rerun.stdout + rerun.stderr).toBe(1);
    expect(rerun.report.notes).toStrictEqual([DEPENDENCY_REVISION_NOTE]);
    expect(rerun.report.checks.flatMap((check) => check.findings)).toStrictEqual(
        checked.report.checks.flatMap((check) => check.findings),
    );
    const compilerSettings = await readFile(join(sandbox.path, getManifestTarget('python', 'basedpyright.json')));
    expect(compilerSettings).toStrictEqual(previous);
});

test.skipIf(isCaseFolding())('staged paths that differ only by letter case keep both spellings and bytes', async () => {
    await using sandbox = await createCaseClashingSandbox();
    const output = await runGspot(sandbox.path, ['check', '--staged', '--only', 'sandbox/report', '--json']);
    const result = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };
    expect(result.code, result.stdout + result.stderr).toBe(1);
    const { report } = result;
    expect(report.checks.map((each) => [each.check, each.status, each.fileCount])).toStrictEqual([
        ['sandbox/report', 'failed', 2],
    ]);
    expect(
        Object.fromEntries(
            report.checks.flatMap(({ findings }) => findings.map(({ file, message }) => [file, message])),
        ),
    ).toStrictEqual({ 'docs/Notes.md': NOTES_MARKDOWN, 'docs/NOTES.md': UPPERCASE_NOTES_MARKDOWN });
});

test('staged checks use index bytes and settings on an unborn branch while preserving unstaged edits', async () => {
    await using sandbox = await createGitSandbox({});
    const settings = buildSandboxSettings(['bash'], { tables: BASH_SYNTAX_CHECK });
    await createFileTree(sandbox.path, { 'gspot.toml': settings, [SCRIPT_SPACES]: BROKEN_IF_SCRIPT });
    runGitStep(sandbox.path, ['add', '-A']);
    const index = runGitStep(sandbox.path, ['ls-files', '--stage', '-z']);
    await writeFile(join(sandbox.path, SCRIPT_SPACES), 'echo repaired only in the working tree\n');
    await writeFile(join(sandbox.path, 'gspot.toml'), 'invalid working settings');
    const commandArguments = ['check', '--staged', '--only', 'project/bash-syntax', '--json'];
    const failedOutput = await runGspot(sandbox.path, commandArguments);
    const failed = { ...failedOutput, report: runReportSchema.parse(JSON.parse(failedOutput.stdout)) };
    expect(failed.code, failed.stdout + failed.stderr).toBe(1);
    const failedReport = failed.report;
    expect(failedReport.comparison?.content).toBe('index');
    expect(failedReport.checks).toMatchObject([
        {
            rerun: 'gspot check --only project/bash-syntax --staged',
            findings: [{ file: SCRIPT_SPACES, line: 1 }],
        },
    ]);
    expect(runGitStep(sandbox.path, ['ls-files', '--stage', '-z'])).toBe(index);
    await writeFile(join(sandbox.path, 'gspot.toml'), settings);
    runGitStep(sandbox.path, ['add', 'gspot.toml', SCRIPT_SPACES]);
    await writeFile(join(sandbox.path, SCRIPT_SPACES), BROKEN_IF_SCRIPT);
    const passedOutput = await runGspot(sandbox.path, commandArguments);
    const passed = { ...passedOutput, report: runReportSchema.parse(JSON.parse(passedOutput.stdout)) };
    expect(passed.code, passed.stdout + passed.stderr).toBe(0);
    expect(passed.report.checks[0]?.status).toBe('passed');
});

test('staged checks read an indexed file when its working file is missing', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { tables: BASH_SYNTAX_CHECK }),
        [SCRIPT_SPACES]: 'echo indexed\n',
    });

    runGitStep(sandbox.path, ['add', '-A']);
    const commandArguments = ['check', '--staged', '--only', 'project/bash-syntax', '--json'];
    await unlink(join(sandbox.path, SCRIPT_SPACES));
    const output = await runGspot(sandbox.path, commandArguments);
    const ran = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };
    expect(ran.code, ran.stdout + ran.stderr).toBe(0);
    expect(ran.report.checks[0]).toMatchObject({ status: 'passed', fileCount: 1 });
});

test('a staged check in a copy reads the pushed commits of the repository, not of the copy', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([], { level: 'all' }) });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    runGitStep(sandbox.path, ['add', '-A']);
    runGitStep(sandbox.path, ['commit', '-qm', 'chore: start']);
    await writeFile(join(sandbox.path, 'notes.md'), NOTES_MARKDOWN);
    runGitStep(sandbox.path, ['add', '-A']);
    runGitStep(sandbox.path, ['commit', '-qm', 'Pushed already']);
    runGitStep(sandbox.path, ['update-ref', 'refs/remotes/origin/main', 'HEAD']);
    runGitStep(sandbox.path, ['symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main']);
    await writeFile(join(sandbox.path, 'notes.md'), '# Staged notes\n');
    runGitStep(sandbox.path, ['add', '-A']);
    await writeFile(join(sandbox.path, 'notes.md'), '# Unstaged notes\n');
    const commandArguments = ['check', '--staged', '--only', 'commits/commitlint-pushed', '--json'];
    const output = await runGspot(sandbox.path, commandArguments);
    const result = { ...output, report: runReportSchema.parse(JSON.parse(output.stdout)) };
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.report.checks[0]).toMatchObject({ status: 'passed', note: 'Checked 0 commit messages.' });
});

test('a staged check with missing tools names the tool files of gspot that changed after they were staged', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'source.sh': BROKEN_IF_SCRIPT,
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    runGitStep(sandbox.path, ['add', '-A']);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings(['bash', 'docker']));
    using updatedSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(updatedSession, openFileSystem(sandbox.path));
    using _lookup = fakeExecutableLookup(null);
    const { code, stdout } = await runGspot(sandbox.path, ['check', '--staged', '--json']);
    const report = runReportSchema.parse(JSON.parse(stdout));
    expect(code).toBe(2);
    expect(report.checks.some(({ status }) => status === 'missing')).toBe(true);
    expect(
        report.notes.filter((note) => note.includes('.gspot/mise.toml has changes that are not staged')),
    ).toHaveLength(1);
});
