import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { commitAll } from '#tests/setup/system/git.ts';
import { runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';

test.each([
    {
        name: 'an added ignore',
        head: buildSandboxSettings([], {
            tables: '[[ignore]]\ncheck = "docs/missing-paths"\npaths = ["a.md"]\nreason = "the path is an example"\n',
        }),
        reason: 'the path is an example',
    },
    {
        name: 'a removed configuration',
        head: buildSandboxSettings([], { tables: '[removed_configurations]\nbash = "no guide lives here"\n' }),
        reason: 'no guide lives here',
    },
    {
        name: 'a raised limit',
        head: buildSandboxSettings([], {
            tables: '[limits]\nmax_file_lines = { value = 500, reason = "the parser is generated" }\n',
        }),
        reason: 'the parser is generated',
    },
])('gspot/weakenings prints $name with its reason as a note', async ({ head, reason }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]), 'a.md': '# A\n' });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), head);
    const only = ['gspot/weakenings'];
    const { report } = await runSandboxChecks(sandbox.path, { only });
    expect(report.checks).toMatchObject([{ check: 'gspot/weakenings', status: 'passed', findings: [] }]);
    expect(report.notes).toStrictEqual([expect.stringContaining(reason) as string]);
});

test('gspot/weakenings reports only the path that widens an ignore', async () => {
    const tables = '[[ignore]]\ncheck = "docs/missing-paths"\npaths = ["a.md"]\nreason = "two words"\n';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables }),
        'a.md': '# A\n',
        'b.md': '# B\n',
    });
    commitAll(sandbox.path);
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        buildSandboxSettings([], { tables: tables.replace('"a.md"', '"a.md", "b.md"') }),
    );
    const only = ['gspot/weakenings'];
    const { report } = await runSandboxChecks(sandbox.path, { only });
    expect(report.checks).toMatchObject([{ check: 'gspot/weakenings', scope: '', status: 'passed', findings: [] }]);
    expect(report.notes).toStrictEqual(['An ignore of docs/missing-paths covers b.md: two words']);
});

test('gspot/weakenings takes a reason through an ignore of the rule', async () => {
    const tables = '[[ignore]]\ncheck = "gspot/weakenings"\nrule = "level"\nreason = "the team chose basic"\n';
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([], { level: 'all' }) });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([], { level: 'basic', tables }));
    const only = ['gspot/weakenings'];
    const { report } = await runSandboxChecks(sandbox.path, { only });
    expect(report.checks).toMatchObject([{ check: 'gspot/weakenings', status: 'passed', findings: [] }]);
    expect(report.notes).toStrictEqual(['An ignore of gspot/weakenings level covers every path: the team chose basic']);
});

test.each([
    { head: '["MIT"]', status: 'passed' },
    { head: '["MIT", "BSD-2-Clause", "ISC"]', status: 'failed' },
    { head: '{value=[],reason="Legal checks separately"}', status: 'passed' },
    { head: undefined, status: 'failed' },
])('a license list changed to $head compares against the old permissions', async ({ head, status }) => {
    const before = buildSandboxSettings(['licenses'], { tables: '[licenses]\nallowed = ["MIT", "ISC"]\n' });
    await using sandbox = await createGitSandbox({ 'gspot.toml': before }, { commit: true });
    const tables = head === undefined ? '' : `[licenses]\nallowed = ${head}\n`;
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings(['licenses'], { tables }));
    const { report } = await runSandboxChecks(sandbox.path, { only: ['gspot/weakenings'] });
    expect(report.checks).toMatchObject([{ check: 'gspot/weakenings', status }]);
    const { findings } = report.checks[0]!;
    if (status === 'failed') {
        expect(findings).toMatchObject([{ rule: 'setting' }]);
        expect(findings[0]?.message).toContain('licenses.allowed moves');
    } else expect(findings).toStrictEqual([]);
    if (head?.startsWith('{') === true)
        expect(report.notes).toContain('licenses.allowed moves from ["MIT","ISC"] to []: Legal checks separately');
});
