import { join } from 'node:path';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { pushOutputSchema } from '#tests/schemas/setup.ts';
import { LICENSE } from '#tests/config/setup/configurations.ts';
import { spawnCommand } from '#tests/setup/system/processes.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { GSPOT_ENVIRONMENT } from '#tests/config/setup/programs.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { CLEAN_BASH_SCRIPT } from '#tests/config/setup/languages.ts';
import { createSharedSandbox } from '#tests/setup/sandboxes/create.ts';
import { test, expect, describe, beforeAll, beforeEach } from 'bun:test';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { CLI_BIN, parsePassingReport } from '#tests/setup/cli/commands.ts';
import { commitAll, runGitStep, readHeadCommit } from '#tests/setup/system/git.ts';
import { COMMIT_MESSAGES, UNTYPED_MESSAGE_RULES } from '#tests/config/integration/general.ts';

async function assertDraftCheck(root: string, draft: string, rules: string[] = []): Promise<void> {
    const command = ['check', '--only', 'commits/commitlint', '--json', '--hook', 'commit-msg', '--', draft];
    const checked = await spawnCommand([process.execPath, CLI_BIN, ...command], {
        cwd: root,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(checked.code, checked.stdout + checked.stderr).toBe(rules.length === 0 ? 0 : 1);
    const report = runReportSchema.parse(JSON.parse(checked.stdout));
    expect(report.checks).toMatchObject([
        { check: 'commits/commitlint', status: rules.length === 0 ? 'passed' : 'failed' },
    ]);
    expect(report.checks[0]!.findings.map(({ rule }) => rule)).toStrictEqual(rules);
}

function resetHookRepository(): void {
    const { root } = installedSandbox();
    runGitStep(root, ['reset', '--hard', 'configured']);
    runGitStep(root, ['clean', '-fd']);
}

function prepareHookRepository(): void {
    const { root } = installedSandbox();
    runGitStep(root, ['add', '-A']);
    runGitStep(root, ['commit', '-qm', 'chore: configure checks', '--no-verify']);
    runGitStep(root, ['tag', 'configured']);
}

async function commitInvalidMessage(root: string): Promise<{ base: string; pushed: string }> {
    const base = readHeadCommit(root)!;
    runGitStep(root, ['commit', '--allow-empty', '-qm', 'docs: add the guide', '--no-verify']);
    await writeFile(join(root, 'more.md'), '# More\n');
    runGitStep(root, ['add', '-A']);
    runGitStep(root, ['commit', '-qm', 'Pushed past the hook.', '--no-verify']);
    const pushed = readHeadCommit(root)!;
    runGitStep(root, ['commit', '--allow-empty', '-qm', 'docs: clarify the guide', '--no-verify']);
    return { base, pushed };
}

test('commitlint accepts exact folder-name scopes or no scope and reports bad messages', async () => {
    const settings = buildSandboxSettings([], {
        level: 'all',
        scopes: [{ path: 'Packages/Core', configurations: [] }],
    });
    await using sandbox = await createGitSandbox({
        'gspot.toml': settings,
        'Packages/Core/source.sh': CLEAN_BASH_SCRIPT,
    });
    const settingsPath = join(sandbox.path, 'gspot.toml');
    commitAll(sandbox.path);

    const installed = await spawnCommand([process.execPath, CLI_BIN, 'install'], {
        cwd: sandbox.path,
        env: { ...GSPOT_ENVIRONMENT },
    });
    expect(installed.code, installed.stdout + installed.stderr).toBe(0);
    const draft = join(sandbox.path, 'draft.txt');
    for (const { message, rule } of COMMIT_MESSAGES) {
        await writeFile(draft, `${message}\n`);
        await assertDraftCheck(sandbox.path, draft, rule === undefined ? [] : [rule]);
    }
    await writeFile(
        settingsPath,
        settings +
            stringify({
                tools: {
                    commitlint: {
                        rules: { 'header-max-length': ['always', 40] },
                    },
                },
            }),
    );
    using generationSession = await openSession(sandbox.path);
    await writeEveryGeneratedFile(generationSession, openFileSystem(sandbox.path));
    await writeFile(draft, `fix(Core): ${'x'.repeat(35)}\n`);
    await assertDraftCheck(sandbox.path, draft, ['header-max-length']);
    for (const message of ['fix(Core): repair source', 'fix: repair source']) {
        await writeFile(draft, `${message}\n`);
        await assertDraftCheck(sandbox.path, draft);
    }
});

const installedSandbox = createSharedSandbox({
    configurations: ['commits'],
    level: 'all',
    files: { LICENSE },
});

describe('a repository with the commit hooks installed', () => {
    beforeAll(prepareHookRepository);

    beforeEach(resetHookRepository);

    test('commitlint-pushed names only the invalid middle commit of a range', async () => {
        const { root } = installedSandbox();
        const command = ['check', '--only', 'commits/commitlint-pushed', '--json'];
        const accepted = await installedSandbox().run(root, command);
        expect(parsePassingReport(accepted).checks).toMatchObject([{ check: 'commits/commitlint-pushed', scope: '' }]);
        const { base, pushed } = await commitInvalidMessage(root);
        const range = await installedSandbox().run(root, [...command, '--base', base]);
        expect(range.code, range.stdout + range.stderr).toBe(1);
        const { checks } = runReportSchema.parse(JSON.parse(range.stdout));
        expect(checks).toMatchObject([{ check: 'commits/commitlint-pushed', status: 'failed' }]);
        const { findings } = checks[0]!;
        expect(findings.map(({ rule }) => rule)).toStrictEqual([...UNTYPED_MESSAGE_RULES]);
        expect(findings.filter(({ message }) => !message.startsWith(`${pushed}: `))).toStrictEqual([]);
    });

    test('the pre-push check reads every pushed commit message, even when the trees are equal', async () => {
        const { root } = installedSandbox();
        const base = readHeadCommit(root)!;
        const tree = runGitStep(root, ['rev-parse', 'HEAD^{tree}']);
        const good = runGitStep(root, ['commit-tree', tree, '-p', base, '-m', 'docs: reviewed']);
        const bad = runGitStep(root, ['commit-tree', tree, '-p', base, '-m', 'Bad message.']);
        const command = ['check', '--hook', 'pre-push', '--only', 'commits/commitlint-pushed', '--json'];
        const rejected = await spawnCommand([process.execPath, CLI_BIN, ...command], {
            cwd: root,
            env: { ...GSPOT_ENVIRONMENT },
            stdin: `refs/heads/good ${good} refs/heads/good ${base}\nrefs/heads/bad ${bad} refs/heads/bad ${base}\n`,
        });
        expect(rejected.code, rejected.stdout + rejected.stderr).toBe(1);
        const report = pushOutputSchema.parse(JSON.parse(rejected.stdout));
        expect(report.revisions.map(({ hash, commits }) => ({ hash, commits }))).toStrictEqual([
            { hash: good, commits: [good] },
            { hash: bad, commits: [bad] },
        ]);
        const { findings } = report.revisions[1]!.report.checks[0]!;
        expect(findings.map(({ rule }) => rule)).toStrictEqual([...UNTYPED_MESSAGE_RULES]);
        expect(findings.filter(({ message }) => !message.startsWith(`${bad}: `))).toStrictEqual([]);
        expect(report.revisions[1]!.report.checks[0]!.note).toMatch(/\b1\b/u);
        const corrected = await spawnCommand([process.execPath, CLI_BIN, ...command], {
            cwd: root,
            env: { ...GSPOT_ENVIRONMENT },
            stdin: `refs/heads/good ${good} refs/heads/good ${base}\n`,
        });
        expect(corrected.code, corrected.stdout + corrected.stderr).toBe(0);
        expect(pushOutputSchema.parse(JSON.parse(corrected.stdout)).revisions).toMatchObject([
            {
                hash: good,
                commits: [good],
                report: {
                    exitCode: 0,
                    checks: [{ check: 'commits/commitlint-pushed', scope: '', status: 'passed', findings: [] }],
                },
            },
        ]);
        expect(readHeadCommit(root)).toBe(base);
    });
});
