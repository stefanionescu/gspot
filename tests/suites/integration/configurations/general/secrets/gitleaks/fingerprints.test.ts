import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { CheckResult } from '#cli/types/engine.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { pushOutputSchema } from '#tests/schemas/setup.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import type { GitleaksHistory } from '#tests/types/integration.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CLI_BIN, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { commitAll, runGitStep, readHeadCommit } from '#tests/setup/system/git.ts';

import {
    API_TOKEN,
    AWS_KEY_ID,
    SECRET_FILES,
    SECRET_FINDINGS,
    FIXED_SECRET_FILES,
} from '#tests/config/integration/general.ts';

async function prepareHistory(root: string): Promise<GitleaksHistory> {
    using generationSession = await openSession(root);
    await writeEveryGeneratedFile(generationSession, openFileSystem(root));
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
    const findings = result?.findings.map(({ file, rule, fingerprint, line, column }) => ({
        file,
        rule,
        fingerprint,
        line,
        column,
    }));
    const expected = SECRET_FINDINGS.map((finding) => ({ ...finding, fingerprint: prefix + finding.fingerprint }));
    expect(findings?.toSorted((left, right) => compareText(left.file, right.file))).toStrictEqual(expected);
    for (const token of [AWS_KEY_ID, API_TOKEN]) expect(output).not.toContain(token);
}

test.each(['working tree', 'index', 'both'])(
    '--base checks secrets in %s and reports each fingerprint once',
    async (source) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['secrets']),
            ...FIXED_SECRET_FILES,
        });
        using session = await openSession(sandbox.path);
        await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
        commitAll(sandbox.path);
        await createFileTree(sandbox.path, SECRET_FILES);
        if (source !== 'working tree') runGitStep(sandbox.path, ['add', '--', ...Object.keys(SECRET_FILES)]);
        if (source === 'index') await createFileTree(sandbox.path, FIXED_SECRET_FILES);
        const command = [
            process.execPath,
            CLI_BIN,
            'check',
            '--only',
            'secrets/gitleaks-staged,secrets/gitleaks-pushed',
            '--json',
            '--verbose',
            '--base',
            'HEAD',
        ];
        const options = { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } };
        const output = await spawnCommand(command, options);
        expect(output.code).toBe(1);
        const report = runReportSchema.parse(JSON.parse(output.stdout));
        expect(report.comparison).toStrictEqual({ content: 'working-tree', reference: 'HEAD' });
        assertSecretFindings(
            report.checks.find((row) => row.check === 'secrets/gitleaks-staged'),
            output.stdout + output.stderr,
            '',
        );
        expect(report.checks.find((row) => row.check === 'secrets/gitleaks-pushed')).toMatchObject({
            status: 'skipped',
            cause: 'condition',
            note: expect.stringContaining('commit') as string,
        });
        const filtered = await spawnCommand([...command, 'identity.py'], options);
        expect(filtered.code).toBe(1);
        const subset = runReportSchema.parse(JSON.parse(filtered.stdout));
        const stagedCheck = subset.checks.find((row) => row.check === 'secrets/gitleaks-staged');
        expect(stagedCheck).toMatchObject({
            status: 'failed',
            fileCount: 1,
            findings: [{ file: 'identity.py', rule: 'aws-access-token' }],
        });
        expect(filtered.stdout + filtered.stderr).not.toContain(AWS_KEY_ID);
    },
);

test('--base keeps findings from an earlier commit after the working copy removes the secret', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']) });
    const { base, leaked } = await prepareHistory(sandbox.path);
    const output = await spawnCommand(
        [process.execPath, CLI_BIN, 'check', '--only', 'secrets/gitleaks-pushed', '--base', base, '--json'],
        { cwd: sandbox.path, env: { ...GSPOT_ENVIRONMENT } },
    );
    expect(output.code, output.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(output.stdout));
    assertSecretFindings(
        report.checks.find((row) => row.check === 'secrets/gitleaks-pushed'),
        output.stdout + output.stderr,
        `${leaked}:`,
    );
});

test('gitleaks reports both staged secrets, hides the tokens, and passes after the fix', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['secrets']) });
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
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
    expect(parsePassingReport(corrected).checks).toMatchObject([{ check: 'secrets/gitleaks-staged', scope: '' }]);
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
    expect(pushOutputSchema.parse(JSON.parse(corrected.stdout)).revisions).toMatchObject([
        {
            hash: removed,
            commits: [removed],
            report: {
                exitCode: 0,
                checks: [{ check: 'secrets/gitleaks-pushed', scope: '', status: 'passed', findings: [] }],
            },
        },
    ]);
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
