import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { writeFile, appendFile } from 'node:fs/promises';
import { openFileSystem } from '#cli/system/files/open.ts';
import { pushOutputSchema } from '#tests/schemas/setup.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CLI_BIN, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { IGNORE_FILE_FINDING } from '#tests/config/setup/configurations.ts';

import {
    API_TOKEN,
    NOTES_FILES,
    NOTES_IGNORE,
    NOTES_FINDINGS,
    HIDDEN_NOTES_FILES,
    HIDDEN_NOTES_FINDINGS,
} from '#tests/config/integration/general.ts';

test('secrets/gitleaks-staged reports a committed secret in a full check, and only a staged one with --staged', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets']),
        'src/config.js': `const token = "${API_TOKEN}";\n`,
    });
    commitAll(sandbox.path);
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'secrets/gitleaks-staged', '--json'];
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const everyFileOutput = await spawnCommand(command, options);
    const everyFile = runReportSchema.parse(JSON.parse(everyFileOutput.stdout)).checks;
    expect(everyFile).toMatchObject([
        { check: 'secrets/gitleaks-staged', status: 'failed', findings: [{ file: 'src/config.js' }] },
    ]);
    commitAll(sandbox.path);
    await createFileTree(sandbox.path, { 'src/staged.js': `const token = "${API_TOKEN}";\n` });
    runGitStep(sandbox.path, ['add', 'src/staged.js']);
    const stagedOutput = await spawnCommand([...command, '--staged'], options);
    const staged = runReportSchema.parse(JSON.parse(stagedOutput.stdout)).checks;
    expect(staged).toMatchObject([
        { check: 'secrets/gitleaks-staged', status: 'failed', findings: [{ file: 'src/staged.js' }] },
    ]);
});

test('a full secrets scan follows what Git lists: a forced file reports, and an excluded file does not', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets']),
        '.gitignore': 'dist/\n',
        'src/value.js': 'export const value = 1;\n',
    });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, '.git/info/exclude'), 'local/\n');
    const secret = `const token = "${API_TOKEN}";\n`;
    await createFileTree(sandbox.path, { 'dist/forced.js': secret, 'local/excluded.js': secret });
    runGitStep(sandbox.path, ['add', '-f', 'dist/forced.js']);
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const output = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'secrets/gitleaks-staged', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    expect(report.checks).toMatchObject([{ status: 'failed', findings: [{ file: 'dist/forced.js' }] }]);
});

test('secrets/gitleaks-staged reports a token placed by hand in a rule file that gspot writes', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets'], { rules: true }) });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    await appendFile(join(sandbox.path, '.gspot/rules/SECRETS.md'), NOTES_FILES['NOTES.md']);
    commitAll(sandbox.path);
    const reported = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'secrets/gitleaks-staged', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(reported.code, reported.stdout + reported.stderr).toBe(1);
    const { checks } = runReportSchema.parse(JSON.parse(reported.stdout));
    expect(checks).toMatchObject([{ findings: [{ file: '.gspot/rules/SECRETS.md' }] }]);
});

test('a path-only ignore leaves secrets/gitleaks-staged on, and an ignore that names it accepts the token', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets'], { tables: stringify({ ignore: [NOTES_IGNORE] }) }),
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    commitAll(sandbox.path);
    await createFileTree(sandbox.path, NOTES_FILES);
    runGitStep(sandbox.path, ['add', 'NOTES.md']);
    const everyFile = [process.execPath, CLI_BIN, 'check', '--only', 'secrets/gitleaks-staged', '--json'];
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const runs = [[...everyFile, '--staged'], everyFile];
    for (const command of runs) {
        const reported = await spawnCommand(command, options);
        expect(reported.code, reported.stdout + reported.stderr).toBe(1);
        const { checks } = runReportSchema.parse(JSON.parse(reported.stdout));
        expect(checks).toMatchObject([{ findings: [...NOTES_FINDINGS] }]);
    }
    const named = { ...NOTES_IGNORE, check: 'secrets/gitleaks-staged' };
    const settings = buildSandboxSettings(['secrets'], { tables: stringify({ ignore: [NOTES_IGNORE, named] }) });
    await writeFile(join(sandbox.path, 'gspot.toml'), settings);
    runGitStep(sandbox.path, ['add', 'gspot.toml']);
    for (const command of runs) {
        const accepted = await spawnCommand(command, options);
        expect(parsePassingReport(accepted).checks).toMatchObject([{ check: 'secrets/gitleaks-staged', scope: '' }]);
    }
});

test('secrets/gitleaks-pushed reports a pushed token under a path-only ignore', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets'], { tables: stringify({ ignore: [NOTES_IGNORE] }) }),
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const base = commitAll(sandbox.path);
    await createFileTree(sandbox.path, NOTES_FILES);
    const leaked = commitAll(sandbox.path, 'docs: add notes');
    const command = ['check', '--hook', 'pre-push', '--only', 'secrets/gitleaks-pushed', '--json'];
    const pushed = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
        stdin: `refs/heads/main ${leaked} refs/heads/main ${base}\n`,
    });
    expect(pushed.code, pushed.stdout + pushed.stderr).toBe(1);
    expect(pushOutputSchema.parse(JSON.parse(pushed.stdout)).revisions[0]?.report.checks[0]?.findings).toMatchObject([
        { file: 'NOTES.md', fingerprint: `${leaked}:NOTES.md:generic-api-key:1` },
    ]);
});

test('both Gitleaks checks report a token behind gitleaks:allow in a file marked -diff, and a .gitleaksignore', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']) });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    const base = commitAll(sandbox.path);
    await createFileTree(sandbox.path, HIDDEN_NOTES_FILES);
    runGitStep(sandbox.path, ['add', '-A']);
    const everyFile = [process.execPath, CLI_BIN, 'check', '--only', 'secrets/gitleaks-staged', '--json'];
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const runs = [
        { command: [...everyFile, '--staged'], findings: HIDDEN_NOTES_FINDINGS },
        { command: everyFile, findings: HIDDEN_NOTES_FINDINGS },
        { command: [...everyFile, '--staged', 'archive.md'], findings: [IGNORE_FILE_FINDING] },
    ];
    for (const { command, findings } of runs) {
        const reported = await spawnCommand(command, options);
        expect(reported.code, reported.stdout + reported.stderr).toBe(1);
        const { checks } = runReportSchema.parse(JSON.parse(reported.stdout));
        expect(checks.flatMap((result) => result.findings)).toMatchObject([...findings]);
    }
    commitAll(sandbox.path, 'docs: add notes');
    const pushed = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--base', base, '--only', 'secrets/gitleaks-pushed', '--json'],
        options,
    );
    expect(pushed.code, pushed.stdout + pushed.stderr).toBe(1);
    const pushedChecks = runReportSchema.parse(JSON.parse(pushed.stdout)).checks;
    expect(pushedChecks.flatMap((result) => result.findings)).toMatchObject([...HIDDEN_NOTES_FINDINGS]);
});
