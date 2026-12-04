import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { stringify } from '@decimalturn/toml-patch';
import { compareText } from '#cli/system/text/order.ts';
import { writeFile, appendFile } from 'node:fs/promises';
import { pushOutputSchema } from '#tests/schemas/setup.ts';
import type { CheckResult } from '#cli/types/engine/run.ts';
import { assertCheckSample } from '#tests/setup/cli/samples.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import type { GitleaksHistory } from '#tests/types/integration.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { applyGeneratedFiles } from '#tests/setup/sandboxes/changes.ts';
import { shareInstalledSandbox } from '#tests/setup/sandboxes/create.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { IGNORE_FILE_FINDING } from '#tests/config/setup/configurations.ts';
import { spawnGspot, parseCheckReport } from '#tests/setup/cli/commands.ts';

import {
    API_TOKEN,
    AWS_KEY_ID,
    NOTES_FILES,
    NOTES_IGNORE,
    SECRET_FILES,
    NOTES_FINDINGS,
    FIXED_SECRET_FILES,
    HIDDEN_NOTES_FILES,
    DOTENV_LINTER_SAMPLE,
    HIDDEN_NOTES_FINDINGS,
} from '#tests/config/integration/general.ts';

async function prepareHistory(root: string): Promise<GitleaksHistory> {
    await applyGeneratedFiles(root);
    await createFileTree(root, FIXED_SECRET_FILES);
    commitAll(root);
    const base = runGitStep(root, ['rev-parse', 'HEAD']);
    await createFileTree(root, SECRET_FILES);
    runGitStep(root, ['add', '-A']);
    runGitStep(root, ['commit', '-qm', 'feat: settings']);
    const leaked = runGitStep(root, ['rev-parse', 'HEAD']);
    await createFileTree(root, FIXED_SECRET_FILES);
    runGitStep(root, ['add', '-A']);
    runGitStep(root, ['commit', '-qm', 'fix: remove settings']);
    const removed = runGitStep(root, ['rev-parse', 'HEAD']);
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

    await applyGeneratedFiles(sandbox.path);
    const everyFile = parseCheckReport(
        await spawnGspot(sandbox.path, ['check', '--only', 'secrets/gitleaks-staged', '--json']),
    ).report.checks;
    expect(everyFile).toMatchObject([
        { check: 'secrets/gitleaks-staged', status: 'failed', findings: [{ file: 'src/config.js' }] },
    ]);
    const command = ['check', '--staged', '--only', 'secrets/gitleaks-staged', '--json'];
    commitAll(sandbox.path);
    await createFileTree(sandbox.path, { 'src/staged.js': `const token = "${API_TOKEN}";\n` });
    runGitStep(sandbox.path, ['add', 'src/staged.js']);
    const staged = parseCheckReport(await spawnGspot(sandbox.path, command)).report.checks;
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
    await applyGeneratedFiles(sandbox.path);
    const { report } = parseCheckReport(
        await spawnGspot(sandbox.path, ['check', '--only', 'secrets/gitleaks-staged', '--json']),
    );
    expect(report.checks).toMatchObject([{ status: 'failed', findings: [{ file: 'dist/forced.js' }] }]);
});

test('gitleaks reports both staged secrets, hides the tokens, and passes after the fix', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']) });
    await applyGeneratedFiles(sandbox.path);
    await createFileTree(sandbox.path, FIXED_SECRET_FILES);
    commitAll(sandbox.path);
    await createFileTree(sandbox.path, SECRET_FILES);
    runGitStep(sandbox.path, ['add', '-A']);
    const staged = parseCheckReport(
        await spawnGspot(sandbox.path, ['check', '--only', 'secrets/gitleaks-staged', '--json']),
    );
    expect(staged.code, staged.stdout + staged.stderr).toBe(1);
    assertSecretFindings(staged.report.checks[0], staged.stdout + staged.stderr, '');
    await createFileTree(sandbox.path, FIXED_SECRET_FILES);
    runGitStep(sandbox.path, ['add', '-A']);
    const corrected = await spawnGspot(sandbox.path, ['check', '--only', 'secrets/gitleaks-staged', '--json']);
    expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
});

test('secrets/gitleaks-pushed reports the secrets of the pushed commits only', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']) });
    const { base, leaked, removed } = await prepareHistory(sandbox.path);
    const command = ['check', '--hook', 'pre-push', '--only', 'secrets/gitleaks-pushed', '--json'];
    const history = await spawnGspot(
        sandbox.path,
        command,
        {},
        {
            stdin: `refs/heads/main ${removed} refs/heads/main ${base}\n`,
        },
    );
    expect(history.code, history.stdout + history.stderr).toBe(1);
    assertSecretFindings(
        pushOutputSchema.parse(JSON.parse(history.stdout)).revisions[0]?.report.checks[0],
        history.stdout + history.stderr,
        `${leaked}:`,
    );
    const corrected = await spawnGspot(
        sandbox.path,
        command,
        {},
        {
            stdin: `refs/heads/main ${removed} refs/heads/main ${leaked}\n`,
        },
    );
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
    const reviewedRevision = runGitStep(sandbox.path, ['rev-parse', 'HEAD']);
    const reviewed = await spawnGspot(
        sandbox.path,
        command,
        {},
        {
            stdin: `refs/heads/main ${reviewedRevision} refs/heads/main ${base}\n`,
        },
    );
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
    const acceptedRevision = runGitStep(sandbox.path, ['rev-parse', 'HEAD']);
    const accepted = await spawnGspot(
        sandbox.path,
        command,
        {},
        {
            stdin: `refs/heads/main ${acceptedRevision} refs/heads/main ${base}\n`,
        },
    );
    expect(accepted.code, accepted.stdout + accepted.stderr).toBe(0);
    expect(pushOutputSchema.parse(JSON.parse(accepted.stdout)).revisions[0]?.report.checks[0]?.findings).toStrictEqual(
        [],
    );
});

test('secrets/gitleaks-staged reports a token placed by hand in a rule file that gspot writes', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets'], { rules: true }) });
    await applyGeneratedFiles(sandbox.path);
    await appendFile(join(sandbox.path, '.gspot/rules/SECRETS.md'), NOTES_FILES['NOTES.md']);
    commitAll(sandbox.path);
    const reported = parseCheckReport(
        await spawnGspot(sandbox.path, ['check', '--only', 'secrets/gitleaks-staged', '--json']),
    );
    expect(reported.code, reported.stdout + reported.stderr).toBe(1);
    expect(reported.report.checks).toMatchObject([{ findings: [{ file: '.gspot/rules/SECRETS.md' }] }]);
});

test('a path-only ignore leaves secrets/gitleaks-staged on, and an ignore that names it accepts the token', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets'], { tables: stringify({ ignore: [NOTES_IGNORE] }) }),
    });
    await applyGeneratedFiles(sandbox.path);
    commitAll(sandbox.path);
    await createFileTree(sandbox.path, NOTES_FILES);
    runGitStep(sandbox.path, ['add', 'NOTES.md']);
    const everyFile = ['check', '--only', 'secrets/gitleaks-staged', '--json'];
    const runs = [[...everyFile, '--staged'], everyFile];
    for (const command of runs) {
        const reported = parseCheckReport(await spawnGspot(sandbox.path, command));
        expect(reported.code, reported.stdout + reported.stderr).toBe(1);
        expect(reported.report.checks).toMatchObject([{ findings: [...NOTES_FINDINGS] }]);
    }
    const named = { ...NOTES_IGNORE, check: 'secrets/gitleaks-staged' };
    const settings = buildSandboxSettings(['secrets'], { tables: stringify({ ignore: [NOTES_IGNORE, named] }) });
    await writeFile(join(sandbox.path, 'gspot.toml'), settings);
    runGitStep(sandbox.path, ['add', 'gspot.toml']);
    for (const command of runs) {
        const accepted = await spawnGspot(sandbox.path, command);
        expect(accepted.code, accepted.stdout + accepted.stderr).toBe(0);
    }
});

test('secrets/gitleaks-pushed reports a pushed token under a path-only ignore', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['secrets'], { tables: stringify({ ignore: [NOTES_IGNORE] }) }),
    });
    await applyGeneratedFiles(sandbox.path);
    const base = commitAll(sandbox.path);
    await createFileTree(sandbox.path, NOTES_FILES);
    const leaked = commitAll(sandbox.path, 'docs: add notes');
    const pushed = await spawnGspot(
        sandbox.path,
        ['check', '--hook', 'pre-push', '--only', 'secrets/gitleaks-pushed', '--json'],
        {},
        { stdin: `refs/heads/main ${leaked} refs/heads/main ${base}\n` },
    );
    expect(pushed.code, pushed.stdout + pushed.stderr).toBe(1);
    expect(pushOutputSchema.parse(JSON.parse(pushed.stdout)).revisions[0]?.report.checks[0]?.findings).toMatchObject([
        { file: 'NOTES.md', fingerprint: `${leaked}:NOTES.md:generic-api-key:1` },
    ]);
});

test('both Gitleaks checks report a token behind gitleaks:allow in a file marked -diff, and a .gitleaksignore', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']) });
    await applyGeneratedFiles(sandbox.path);
    const base = commitAll(sandbox.path);
    await createFileTree(sandbox.path, HIDDEN_NOTES_FILES);
    runGitStep(sandbox.path, ['add', '-A']);
    const everyFile = ['check', '--only', 'secrets/gitleaks-staged', '--json'];
    const runs = [
        { command: [...everyFile, '--staged'], findings: HIDDEN_NOTES_FINDINGS },
        { command: everyFile, findings: HIDDEN_NOTES_FINDINGS },
        { command: [...everyFile, '--staged', 'archive.md'], findings: [IGNORE_FILE_FINDING] },
    ];
    for (const { command, findings } of runs) {
        const reported = parseCheckReport(await spawnGspot(sandbox.path, command));
        expect(reported.code, reported.stdout + reported.stderr).toBe(1);
        expect(reported.report.checks.flatMap((result) => result.findings)).toMatchObject([...findings]);
    }
    commitAll(sandbox.path, 'docs: add notes');
    const pushed = parseCheckReport(
        await spawnGspot(sandbox.path, ['check', '--base', base, '--only', 'secrets/gitleaks-pushed', '--json']),
    );
    expect(pushed.code, pushed.stdout + pushed.stderr).toBe(1);
    expect(pushed.report.checks.flatMap((result) => result.findings)).toMatchObject([...HIDDEN_NOTES_FINDINGS]);
});

const installedSandbox = shareInstalledSandbox({
    install: false,
    configurations: ['secrets'],
    files: { '.env.example': 'PORT=3000\n' },
});

test('secrets/dotenv-linter reports .env.example and passes after the fix', async () => {
    await assertCheckSample(installedSandbox(), DOTENV_LINTER_SAMPLE);
});
