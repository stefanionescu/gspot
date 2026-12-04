import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { rm, writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
import { commitAll, runGitStep } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { WEAKENING_UNCHANGED_NOTE, WEAKENING_ADDED_FILE_NOTE } from '#cli/config/configurations/gspot.ts';

test('gspot/weakenings compares with the base of the run, not the last commit', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([], { level: 'all' }) });
    const base = commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([], { level: 'basic' }));
    commitAll(sandbox.path, 'lower the level');
    const only = ['gspot/weakenings'];
    const selection = { content: 'working-tree', reference: base, base } as const;
    const { report } = await runChecks(await openSession(sandbox.path), buildRunOptions({ only, selection }));
    expect(report.checks).toMatchObject([
        { check: 'gspot/weakenings', status: 'failed', findings: [{ rule: 'level' }] },
    ]);
    expect(report.notes).toStrictEqual([]);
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
    const only = ['gspot/weakenings'];
    const selection = { content: 'working-tree', reference: base, base } as const;
    const { report } = await runChecks(await openSession(sandbox.path), buildRunOptions({ only, selection }));
    expect(report.checks).toMatchObject([{ check: 'gspot/weakenings', status: 'passed', findings: [] }]);
    expect(report.notes).toStrictEqual([]);
});

test('gspot/weakenings reports a skip when the run has no base and gspot.toml matches HEAD', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const base = commitAll(sandbox.path);
    const only = ['gspot/weakenings'];
    const skipped = await runChecks(await openSession(sandbox.path), buildRunOptions({ only }));
    const selection = { content: 'working-tree', reference: base, base } as const;
    const compared = await runChecks(await openSession(sandbox.path), buildRunOptions({ only, selection }));
    expect(skipped.report.checks).toMatchObject([
        { check: 'gspot/weakenings', status: 'skipped', cause: 'condition', note: WEAKENING_UNCHANGED_NOTE },
    ]);
    expect(compared.report.checks).toMatchObject([{ check: 'gspot/weakenings', status: 'passed', findings: [] }]);
    expect([...skipped.report.notes, ...compared.report.notes]).toStrictEqual([]);
});

test('gspot/weakenings reports a skip for a CRLF checkout of gspot.toml that Git holds unchanged at HEAD', async () => {
    const settings = buildSandboxSettings([]);
    await using sandbox = await createGitSandbox({ 'gspot.toml': settings });
    runGitStep(sandbox.path, ['config', 'core.autocrlf', 'true']);
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), settings.replaceAll('\n', '\r\n'));
    const only = ['gspot/weakenings'];
    const { report } = await runChecks(await openSession(sandbox.path), buildRunOptions({ only }));
    expect(report.checks).toMatchObject([
        { check: 'gspot/weakenings', status: 'skipped', cause: 'condition', note: WEAKENING_UNCHANGED_NOTE },
    ]);
    expect(report.notes).toStrictEqual([]);
});

test('gspot/weakenings reports a skip that names the revision it compares with when that revision lacks gspot.toml', async () => {
    const only = ['gspot/weakenings'];
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]), 'a.md': '# A\n' });
    const unborn = await runChecks(await openSession(sandbox.path), buildRunOptions({ only }));
    runGitStep(sandbox.path, ['add', 'a.md']);
    runGitStep(sandbox.path, ['commit', '-qm', 'before gspot']);
    const base = runGitStep(sandbox.path, ['rev-parse', 'HEAD']);
    const uncommitted = await runChecks(await openSession(sandbox.path), buildRunOptions({ only }));
    commitAll(sandbox.path, 'add gspot');
    const selection = { content: 'working-tree', reference: base, base } as const;
    const added = await runChecks(await openSession(sandbox.path), buildRunOptions({ only, selection }));
    const runs = [unborn, uncommitted, added];
    expect(runs.map(({ report }) => report.checks)).toMatchObject(
        ['HEAD', 'HEAD', base].map((revision) => [
            {
                check: 'gspot/weakenings',
                status: 'skipped',
                cause: 'condition',
                note: WEAKENING_ADDED_FILE_NOTE.replace('{revision}', () => revision),
            },
        ]),
    );
    expect(runs.flatMap(({ report }) => report.notes)).toStrictEqual([]);
});

test('gspot/weakenings compares with the shipped defaults when gspot refuses the base gspot.toml', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': 'unknown_key = true\n' });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([]));
    const only = ['gspot/weakenings'];
    const { report } = await runChecks(await openSession(sandbox.path), buildRunOptions({ only }));
    expect(report.checks).toMatchObject([
        { check: 'gspot/weakenings', status: 'failed', findings: [{ rule: 'hooks' }, { rule: 'rule-files' }] },
    ]);
    expect(report.notes).toStrictEqual([]);
});

test('a base file with an unknown key still compares its level and switches', async () => {
    const head = buildSandboxSettings([], { level: 'basic' });
    await using sandbox = await createGitSandbox({
        'gspot.toml': `unknown_key = true\n${buildSandboxSettings([], { level: 'all' })}`,
    });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), head);
    const only = ['gspot/weakenings'];
    const { report } = await runChecks(await openSession(sandbox.path), buildRunOptions({ only }));
    expect(report.checks).toMatchObject([
        { check: 'gspot/weakenings', status: 'failed', findings: [{ rule: 'level' }] },
    ]);
    expect(report.notes).toStrictEqual([]);
});
