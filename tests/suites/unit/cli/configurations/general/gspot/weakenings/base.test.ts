import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { rm, writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import type { RunSelection } from '#cli/types/engine/plan.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import type { WeakeningReport } from '#tests/types/configurations.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { WEAKENING_UNCHANGED_NOTE, WEAKENING_ADDED_FILE_NOTE } from '#cli/config/configurations/gspot.ts';

async function readWeakeningReport(root: string, selection?: RunSelection): Promise<WeakeningReport> {
    const session = await openSession(root);
    const { report } = await runChecks(session, buildRunOptions({ only: ['gspot/weakenings'], selection }));
    const checks = report.checks.map(({ status, cause, note, findings }) => ({
        status,
        cause,
        note,
        rules: findings.map(({ rule }) => rule),
    }));
    return { checks, notes: report.notes };
}

test('gspot/weakenings compares with the base of the run, not the last commit', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([], { level: 'all' }) });
    const base = commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([], { level: 'basic' }));
    commitAll(sandbox.path, 'lower the level');
    expect(await readWeakeningReport(sandbox.path, { content: 'working-tree', reference: base, base })).toStrictEqual({
        checks: [{ status: 'failed', cause: undefined, note: undefined, rules: ['level'] }],
        notes: [],
    });
});

test('gspot/weakenings keeps quiet about a scope whose folder went with it', async () => {
    const scope = [{ path: 'gone', configurations: ['docs'] }];
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { scopes: scope }),
        'gone/a.md': '# A\n',
    });
    const base = commitAll(sandbox.path);
    await rm(join(sandbox.path, 'gone'), { recursive: true });
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([]));
    commitAll(sandbox.path, 'scope gone');
    expect(await readWeakeningReport(sandbox.path, { content: 'working-tree', reference: base, base })).toStrictEqual({
        checks: [{ status: 'passed', cause: undefined, note: undefined, rules: [] }],
        notes: [],
    });
});

test('gspot/weakenings reports a skip when the run has no base and gspot.toml matches HEAD', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const base = commitAll(sandbox.path);
    expect(await readWeakeningReport(sandbox.path)).toStrictEqual({
        checks: [{ status: 'skipped', cause: 'condition', note: WEAKENING_UNCHANGED_NOTE, rules: [] }],
        notes: [],
    });
    expect(await readWeakeningReport(sandbox.path, { content: 'working-tree', reference: base, base })).toStrictEqual({
        checks: [{ status: 'passed', cause: undefined, note: undefined, rules: [] }],
        notes: [],
    });
});

test('gspot/weakenings reports a skip for a CRLF checkout of gspot.toml that Git holds unchanged at HEAD', async () => {
    const settings = buildSandboxSettings([]);
    await using sandbox = await createGitSandbox({ 'gspot.toml': settings });
    runGitStep(sandbox.path, ['config', 'core.autocrlf', 'true']);
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), settings.replaceAll('\n', '\r\n'));
    expect(await readWeakeningReport(sandbox.path)).toStrictEqual({
        checks: [{ status: 'skipped', cause: 'condition', note: WEAKENING_UNCHANGED_NOTE, rules: [] }],
        notes: [],
    });
});

test('gspot/weakenings reports a skip that names the revision it compares with when that revision lacks gspot.toml', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]), 'a.md': '# A\n' });
    const unborn = await readWeakeningReport(sandbox.path);
    runGitStep(sandbox.path, ['add', 'a.md']);
    runGitStep(sandbox.path, ['commit', '-qm', 'before gspot']);
    const base = runGitStep(sandbox.path, ['rev-parse', 'HEAD']);
    const uncommitted = await readWeakeningReport(sandbox.path);
    commitAll(sandbox.path, 'add gspot');
    const added = await readWeakeningReport(sandbox.path, { content: 'working-tree', reference: base, base });
    expect([unborn, uncommitted, added]).toStrictEqual(
        ['HEAD', 'HEAD', base].map((revision) => ({
            checks: [
                {
                    status: 'skipped',
                    cause: 'condition',
                    note: WEAKENING_ADDED_FILE_NOTE.replace('{revision}', () => revision),
                    rules: [],
                },
            ],
            notes: [],
        })),
    );
});

test('gspot/weakenings compares with the shipped defaults when gspot refuses the base gspot.toml', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': 'unknown_key = true\n' });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([]));
    expect(await readWeakeningReport(sandbox.path)).toStrictEqual({
        checks: [{ status: 'failed', cause: undefined, note: undefined, rules: ['hooks', 'rule-files'] }],
        notes: [],
    });
});

test('a base file with an unknown key still compares its level and switches', async () => {
    const head = buildSandboxSettings([], { level: 'basic' });
    await using sandbox = await createGitSandbox({
        'gspot.toml': `unknown_key = true\n${buildSandboxSettings([], { level: 'all' })}`,
    });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), head);
    expect(await readWeakeningReport(sandbox.path)).toStrictEqual({
        checks: [{ status: 'failed', cause: undefined, note: undefined, rules: ['level'] }],
        notes: [],
    });
});
