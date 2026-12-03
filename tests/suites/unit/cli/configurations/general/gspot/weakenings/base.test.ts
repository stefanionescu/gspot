import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { rm, writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import type { RunSelection } from '#cli/types/engine/plan.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { WEAKENING_SKIP_NOTE } from '#cli/config/configurations/gspot.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

async function readCheckStates(
    root: string,
    selection?: RunSelection,
): Promise<Array<{ status: string; note?: string | undefined; rules: Array<string | undefined> }>> {
    const session = await openSession(root);
    const { report } = await runChecks(session, buildRunOptions({ only: ['gspot/weakenings'], selection }));
    return report.checks.map(({ status, note, findings }) => ({
        status,
        note,
        rules: findings.map(({ rule }) => rule),
    }));
}

test('gspot/weakenings compares with the base of the run, not the last commit', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([], { level: 'all' }) });
    const base = commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([], { level: 'basic' }));
    commitAll(sandbox.path, 'lower the level');
    expect(await readCheckStates(sandbox.path, { content: 'working-tree', reference: base, base })).toStrictEqual([
        { status: 'failed', note: undefined, rules: ['level'] },
    ]);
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
    expect(await readCheckStates(sandbox.path, { content: 'working-tree', reference: base, base })).toStrictEqual([
        { status: 'passed', note: undefined, rules: [] },
    ]);
});

test('gspot/weakenings reports a skip when the run has no base and gspot.toml matches HEAD', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const base = commitAll(sandbox.path);
    expect(await readCheckStates(sandbox.path)).toStrictEqual([
        { status: 'skipped', note: WEAKENING_SKIP_NOTE, rules: [] },
    ]);
    expect(await readCheckStates(sandbox.path, { content: 'working-tree', reference: base, base })).toStrictEqual([
        { status: 'passed', note: undefined, rules: [] },
    ]);
});

test('gspot/weakenings compares with the shipped defaults when gspot refuses the base gspot.toml', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': 'unknown_key = true\n' });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([]));
    expect(await readCheckStates(sandbox.path)).toStrictEqual([
        { status: 'failed', note: undefined, rules: ['hooks', 'rule-files'] },
    ]);
});

test('a base file with an unknown key still compares its level and switches', async () => {
    const head = buildSandboxSettings([], { level: 'basic' });
    await using sandbox = await createGitSandbox({
        'gspot.toml': `unknown_key = true\n${buildSandboxSettings([], { level: 'all' })}`,
    });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), head);
    expect(await readCheckStates(sandbox.path)).toStrictEqual([
        { status: 'failed', note: undefined, rules: ['level'] },
    ]);
});
