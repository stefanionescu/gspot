import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { CLI_BIN } from '#tests/setup/cli/commands.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { CheckResult } from '#cli/types/engine.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { writeFile, appendFile } from 'node:fs/promises';
import { pushOutputSchema } from '#tests/schemas/setup.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import type { GitleaksHistory } from '#tests/types/integration.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { IGNORE_FILE_FINDING } from '#tests/config/setup/configurations.ts';
import { commitAll, runGitStep, readHeadCommit } from '#tests/setup/system/git.ts';

import {
    API_TOKEN,
    AWS_KEY_ID,
    NOTES_FILES,
    NOTES_IGNORE,
    SECRET_FILES,
    NOTES_FINDINGS,
    FIXED_SECRET_FILES,
    HIDDEN_NOTES_FILES,
    HIDDEN_NOTES_FINDINGS,
} from '#tests/config/integration/general.ts';

async function prepareHistory(root: string): Promise<GitleaksHistory> {
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFiles(root));
    await createFileTree(root, FIXED_SECRET_FILES);
    const base = commitAll(root);
    await createFileTree(root, SECRET_FILES);
    const leaked = commitAll(root, 'feat: settings');
    await createFileTree(root, FIXED_SECRET_FILES);
    const removed = commitAll(root, 'fix: remove settings');
    return { base, leaked, removed };
}

function assertSecretFindings(result: CheckResult | undefined, output: string, prefix: string): void {
    expect(result?.status).toBe('failed');
    expect(
        result?.findings
            .map(({ file, rule, fingerprint, line, column }) => ({ file, rule, fingerprint, line, column }))
            .toSorted((left, right) => compareText(left.file, right.file)),
    ).toStrictEqual([
        {
            file: 'credential,é.py',
            rule: 'generic-api-key',
            fingerprint: `${prefix}credential,é.py:generic-api-key:1`,
            line: 1,
            column: 1,
        },
        {
            file: 'identity.py',
            rule: 'aws-access-token',
            fingerprint: `${prefix}identity.py:aws-access-token:1`,
            line: 1,
            column: 22,
        },
    ]);
    for (const token of [AWS_KEY_ID, API_TOKEN]) expect(output).not.toContain(token);
}

test('secrets/gitleaks-staged reports a committed secret in a full check, and only a staged one with --staged', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets']),
        'src/config.js': `const token = "${API_TOKEN}";\n`,
    });
    commitAll(sandbox.path);
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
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
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
    const output = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'secrets/gitleaks-staged', '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    expect(report.checks).toMatchObject([{ status: 'failed', findings: [{ file: 'dist/forced.js' }] }]);
});

test('gitleaks reports both staged secrets, hides the tokens, and passes after the fix', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']) });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
    await createFileTree(sandbox.path, FIXED_SECRET_FILES);
    commitAll(sandbox.path);
    await createFileTree(sandbox.path, SECRET_FILES);
    runGitStep(sandbox.path, ['add', '-A']);
    const command = [process.execPath, CLI_BIN, 'check', '--only', 'secrets/gitleaks-staged', '--json'];
    const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
    const staged = await spawnCommand(command, options);
    expect(staged.code, staged.stdout + staged.stderr).toBe(1);
    const stagedChecks = runReportSchema.parse(JSON.parse(staged.stdout)).checks;
    assertSecretFindings(stagedChecks[0], staged.stdout + staged.stderr, '');
    await createFileTree(sandbox.path, FIXED_SECRET_FILES);
    runGitStep(sandbox.path, ['add', '-A']);
    const corrected = await spawnCommand(command, options);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
});

test('secrets/gitleaks-pushed reports the secrets of the pushed commits only', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']) });
    const { base, leaked, removed } = await prepareHistory(sandbox.path);
    const command = ['check', '--hook', 'pre-push', '--only', 'secrets/gitleaks-pushed', '--json'];
    const history = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
        stdin: `refs/heads/main ${removed} refs/heads/main ${base}\n`,
    });
    expect(history.code, history.stdout + history.stderr).toBe(1);
    const pushed = pushOutputSchema.parse(JSON.parse(history.stdout)).revisions[0]?.report.checks[0];
    assertSecretFindings(pushed, history.stdout + history.stderr, `${leaked}:`);
    const corrected = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
        stdin: `refs/heads/main ${removed} refs/heads/main ${leaked}\n`,
    });
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
});

test('secrets/gitleaks-pushed drops a finding only when an ignore names its exact fingerprint, and never prints a token', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']) });
    const { base, leaked } = await prepareHistory(sandbox.path);
    const command = ['check', '--hook', 'pre-push', '--only', 'secrets/gitleaks-pushed', '--json'];
    const settings = buildSandboxSettings(['secrets']);
    const identityIgnore = {
        check: 'secrets/gitleaks-pushed',
        rule: `${leaked}:identity.py:aws-access-token:1`,
        reason: 'The exact historical token is an inert example.',
    };
    await writeFile(join(sandbox.path, 'gspot.toml'), settings + stringify({ ignore: [identityIgnore] }));
    runGitStep(sandbox.path, ['add', 'gspot.toml']);
    runGitStep(sandbox.path, ['commit', '-qm', 'docs: review historical token']);
    const reviewedRevision = readHeadCommit(sandbox.path)!;
    const reviewed = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
        stdin: `refs/heads/main ${reviewedRevision} refs/heads/main ${base}\n`,
    });
    expect(reviewed.code, reviewed.stdout + reviewed.stderr).toBe(1);
    const findings = pushOutputSchema.parse(JSON.parse(reviewed.stdout)).revisions[0]?.report.checks[0]?.findings;
    expect(findings?.map(({ file, rule, fingerprint, line }) => ({ file, rule, fingerprint, line }))).toStrictEqual([
        {
            file: 'credential,é.py',
            rule: 'generic-api-key',
            fingerprint: `${leaked}:credential,é.py:generic-api-key:1`,
            line: 1,
        },
    ]);
    for (const token of [AWS_KEY_ID, API_TOKEN]) expect(reviewed.stdout + reviewed.stderr).not.toContain(token);
    const credentialIgnore = {
        check: 'secrets/gitleaks-pushed',
        rule: `${leaked}:credential,é.py:generic-api-key:1`,
        reason: 'The other exact historical token is an inert example.',
    };
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        settings + stringify({ ignore: [identityIgnore, credentialIgnore] }),
    );
    runGitStep(sandbox.path, ['add', 'gspot.toml']);
    runGitStep(sandbox.path, ['commit', '-qm', 'docs: review other historical token']);
    const acceptedRevision = readHeadCommit(sandbox.path)!;
    const accepted = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
        stdin: `refs/heads/main ${acceptedRevision} refs/heads/main ${base}\n`,
    });
    expect(accepted.code, accepted.stdout + accepted.stderr).toBe(0);
    const acceptedReport = pushOutputSchema.parse(JSON.parse(accepted.stdout)).revisions[0]?.report;
    expect(acceptedReport?.checks[0]?.findings).toStrictEqual([]);
});

test('secrets/gitleaks-staged reports a token placed by hand in a rule file that gspot writes', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets'], { rules: true }) });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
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
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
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
        expect(accepted.code, accepted.stdout + accepted.stderr).toBe(0);
    }
});

test('secrets/gitleaks-pushed reports a pushed token under a path-only ignore', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets'], { tables: stringify({ ignore: [NOTES_IGNORE] }) }),
    });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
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
    await writeEveryGeneratedFile(generationSession, openFiles(sandbox.path));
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
