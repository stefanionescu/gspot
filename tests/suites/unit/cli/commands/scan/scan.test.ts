import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, spyOn, expect } from 'bun:test';
import { parse } from '@decimalturn/toml-patch';
import { MISE_PROGRAM } from '#cli/config/system.ts';
import type { TomlTable } from '#cli/types/settings.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { readTree } from '#tests/setup/system/files.ts';
import type { ScanReport } from '#cli/types/commands.ts';
import { scanOutputSchema } from '#tests/schemas/setup.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { readConfigurations } from '#cli/manifests/read.ts';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import * as installers from '#cli/tools/installers/install.ts';
import { buildToolLockfiles } from '#tests/setup/cli/tools.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { SCAN_SETTINGS_MESSAGE } from '#cli/config/commands/setup.ts';
import { CHECKSUM_MISMATCH_MESSAGE } from '#cli/config/tools/mise.ts';
import { EMPTY_TOOL_INSTALL } from '#tests/config/setup/sandboxes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CHECKSUM_MISMATCH_OUTPUT } from '#tests/config/setup/programs.ts';
import { fakeCommands, fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import { SWIFT_UI_FILES, EXAMPLE_PYPROJECT } from '#tests/config/setup/languages.ts';
import { GSPOT_SCAN, GSPOT_PATHS, GSPOT_INSTALL, MISE_LOCKFILE } from '#cli/config/manifests.ts';

async function runScan(root: string): Promise<ScanReport> {
    using _install = spyOn(installers, 'installTools').mockResolvedValue(EMPTY_TOOL_INSTALL);
    const result = await runGspot(root, ['scan', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    return scanOutputSchema.parse(JSON.parse(result.stdout));
}

test('scan refuses a repository that already has a gspot.toml', async () => {
    using _install = spyOn(installers, 'installTools').mockResolvedValue(EMPTY_TOOL_INSTALL);
    await using sandbox = await createGitSandbox({ 'gspot.toml': 'configurations = []\n', 'README.md': '# Example\n' });
    commitAll(sandbox.path);
    const result = await runGspot(sandbox.path, ['scan', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchObject({ error: 'arguments', message: SCAN_SETTINGS_MESSAGE });
});

test('after a checksum mismatch, scan advises gspot scan, because gspot install fails without a gspot.toml', async () => {
    await using sandbox = await createGitSandbox({ 'entry.sh': 'echo example\n' }, { commit: true });
    const lockfile = buildToolLockfiles(readConfigurations().values().toArray())[GSPOT_PATHS.miseLockfile]!;
    const mise = join(tmpdir(), 'test-tools', MISE_PROGRAM);
    using _lookup = fakeExecutableLookup((name) => (name === MISE_PROGRAM ? mise : undefined));
    using _commands = fakeCommands(undefined, async (command, options) => {
        if (command[0] !== MISE_PROGRAM)
            return { code: 0, stdout: '11.19.0\n', stderr: '', end: 'exited', duration: 1 };
        if (command[1] === 'lock') await writeFile(join(options.cwd, MISE_LOCKFILE), lockfile);
        return {
            code: 0,
            stdout: '',
            stderr: '',
            end: 'exited',
            duration: 1,
            ...(command[1] === 'install' && { code: 1, stderr: CHECKSUM_MISMATCH_OUTPUT }),
        };
    });
    const result = await runGspot(sandbox.path, ['scan', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(2);
    const { error, message } = JSON.parse(result.stdout) as { error: string; message: string };
    expect(error).toBe('install');
    expect(message).toEndWith(CHECKSUM_MISMATCH_MESSAGE.replace('<command>', () => GSPOT_SCAN));
    expect(message).not.toContain(GSPOT_INSTALL);
});

test('after the Swift grammar fails verification, scan advises gspot scan, because gspot install fails without a gspot.toml', async () => {
    await using sandbox = await createGitSandbox(SWIFT_UI_FILES, { commit: true });
    await using cache = await testdir();
    using _request = spyOn(globalThis, 'fetch').mockImplementation(
        Object.assign(() => Promise.resolve(new Response('other bytes')), { preconnect: fetch.preconnect }),
    );
    const result = await runGspot(sandbox.path, ['scan', '--json'], { XDG_CACHE_HOME: cache.path });
    expect(result.code, result.stdout + result.stderr).toBe(2);
    const { error, message } = JSON.parse(result.stdout) as { error: string; message: string };
    expect(error).toBe('install');
    expect(message).toContain('swift grammar');
    expect(message).toContain(`Run ${GSPOT_SCAN} again`);
    expect(message).not.toContain(GSPOT_INSTALL);
});

test('scan refuses a repository that tracks no file, because the copy it checks holds only tracked files', async () => {
    using install = spyOn(installers, 'installTools').mockResolvedValue(EMPTY_TOOL_INSTALL);
    await using sandbox = await createGitSandbox({ 'package.json': '{"private":true}\n', 'src/a.js': 'export {};\n' });
    const result = await runGspot(sandbox.path, ['scan', '--json']);
    expect(result.code).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchObject({ error: 'arguments' });
    expect(install).not.toHaveBeenCalled();
});

test('scan reports its run and the plan of init, and leaves the repository as it was', async () => {
    await using sandbox = await createGitSandbox({
        '.env.example': 'OTHER=\n',
        '.eslintrc.json': '{}\n',
        'package.json': '{"name":"example","private":true,"type":"module"}\n',
        'src/a.js': 'export const value = process.env.API_URL;\n',
    });
    commitAll(sandbox.path);
    const before = await readTree(sandbox.path);
    const report = await runScan(sandbox.path);
    expect(report.plan.deleted.map(({ path }) => path)).toContain('.eslintrc.json');
    expect(report.categories.find(({ name }) => name === 'Secrets')?.examples).toMatchObject([
        { check: 'secrets/environment-examples', file: 'src/a.js', line: 1 },
    ]);
    expect(report.nextSteps).toStrictEqual([
        `npm install --save-dev --save-exact @gspothq/cli@${cliPackage.version}`,
        'npm exec --no -- gspot init',
        'Commit the setup files.',
        'Fix each file as you touch it.',
    ]);
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});

test('scan runs the gspot commit checks of the planned setup', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"name":"example","private":true,"type":"module","scripts":{"lint":"eslint ."}}\n',
        'src/a.js': 'export const value = 1\n',
    });
    commitAll(sandbox.path);
    const report = await runScan(sandbox.path);
    const results = report.checks.filter(({ check }) => check.startsWith('gspot/'));
    expect(results.find(({ check }) => check === 'gspot/detected-configurations')?.status).toBe('passed');
    expect(
        results.find(({ check }) => check === 'gspot/conflicting-configs')?.findings.map(({ rule }) => rule),
    ).toStrictEqual(['lint-command']);
});

test('scan leaves the pin out of its copy, so the lockfile of the repository stays current', async () => {
    await using sandbox = await createGitSandbox({
        'package.json': '{"name":"example","private":true,"type":"module"}\n',
        'package-lock.json': '{"name":"example","lockfileVersion":3,"packages":{"":{"name":"example"}}}\n',
        'src/a.js': 'export const value = 1;\n',
    });
    commitAll(sandbox.path);
    const { checks } = await runScan(sandbox.path);
    expect(checks.find(({ check }) => check === 'dependencies/stale-lockfile')?.findings).toStrictEqual([]);
});

test('scan links the Python environment of the repository into its copy', async () => {
    await using sandbox = await createGitSandbox({
        '.gitignore': '.venv/\n',
        'pyproject.toml': EXAMPLE_PYPROJECT,
        'main.py': 'VALUE = 1\n',
    });
    commitAll(sandbox.path);
    await mkdir(join(sandbox.path, '.venv'));
    await writeFile(join(sandbox.path, '.venv/pyvenv.cfg'), 'home = /usr/bin\n');
    const { checks } = await runScan(sandbox.path);
    // Without the link, the note asks for a .venv folder; with it, the note names the first tool that the run lacks.
    expect(checks.find(({ check }) => check === 'python/deptry')?.note).toMatch(
        /^[\w.-]+ \S+ is not installed\. Run gspot install\.$/u,
    );
});

test('scan reads the hooks of the repository, and not the hooks of its copy', async () => {
    await using sandbox = await createGitSandbox({
        '.husky/pre-commit': 'npm test\n',
        'README.md': '# Example\n',
    });
    commitAll(sandbox.path);
    runGitStep(sandbox.path, ['config', 'core.hooksPath', '.husky/_']);
    const husky = await runScan(sandbox.path);
    expect(husky.plan.keep.map(({ path }) => path)).toContain('.husky');
    runGitStep(sandbox.path, ['config', '--unset', 'core.hooksPath']);
    await writeFile(join(sandbox.path, '.git/hooks/pre-commit'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    const gitFolder = await runScan(sandbox.path);
    expect(gitFolder.plan.keep.map(({ path }) => path)).toStrictEqual(['.git/hooks']);
});

test('scan reads the staged files, so a file that Git does not track stays out of the report', async () => {
    await using sandbox = await createGitSandbox({ 'README.md': '# Example\n' }, { commit: true });
    await writeFile(join(sandbox.path, 'NOTES.md'), '# Notes\n');
    const { totals } = await runScan(sandbox.path);
    expect(totals.files).toBe(1);
});

test.each(['init', 'scan'])('%s explains an omitted Python detection before installing anything', async (command) => {
    using install = spyOn(installers, 'installTools').mockResolvedValue(EMPTY_TOOL_INSTALL);
    await using sandbox = await createGitSandbox(
        { 'worker.py': 'answer = 1\n', 'one.sql': 'SELECT 1;\n' },
        { commit: true },
    );
    const before = await readTree(sandbox.path);
    const result = await runGspot(sandbox.path, [command, '--configurations', 'sql', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchObject({ error: 'arguments' });
    expect(result.stdout).toContain('python');
    expect(result.stdout).toContain('.py');
    expect(result.stdout).toContain('--from');
    expect(install).not.toHaveBeenCalled();
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});

test.each([
    { flags: ['--configurations', 'sql', '--level', 'all'], level: 'all', maximum: undefined },
    { flags: ['--from', 'team.toml', '--level', 'all'], level: 'all', maximum: 90 },
])('scan and init resolve the same flags $flags', async ({ flags, level, maximum }) => {
    using _install = spyOn(installers, 'installTools').mockResolvedValue(EMPTY_TOOL_INSTALL);
    await using sandbox = await createGitSandbox({ 'one.sql': 'SELECT 1;\n' }, { commit: true });
    await writeFile(
        join(sandbox.path, 'team.toml'),
        `configurations = ["sql"]
[sql]
dialect = "postgres"
[limits]
max_file_lines = 90
`,
    );
    const before = await readTree(sandbox.path);
    const result = await runGspot(sandbox.path, ['scan', ...flags, '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    const scan = scanOutputSchema.parse(JSON.parse(result.stdout));
    expect(scan.plan.level).toBe(level);
    expect(scan.plan.configurations.map((row) => row.configuration)).toContain('sql');
    expect(scan.nextSteps.some((step) => step.includes('init') && step.includes('--level all'))).toBe(true);
    expect(await readTree(sandbox.path)).toStrictEqual(before);
    const initialized = await runGspot(sandbox.path, ['init', ...flags, '--json']);
    expect(initialized.code, initialized.stdout + initialized.stderr).toBe(0);
    expect(JSON.parse(initialized.stdout)).toMatchObject({ plan: { level, configurations: scan.plan.configurations } });
    const preview = parse(scan.settingsText) as TomlTable;
    expect(preview).not.toHaveProperty('sql.dialect');
    const written: unknown = parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8'));
    expect(written).toStrictEqual(preview);
    expect(preview['limits']).toStrictEqual(maximum === undefined ? undefined : { max_file_lines: maximum });
});
