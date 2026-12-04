import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { runChecks } from '#cli/engine/run/checks.ts';
import { commitAll } from '#tests/setup/system/git.ts';
import { buildRunOptions } from '#tests/setup/cli/run.ts';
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
    const { report } = await runChecks(await openSession(sandbox.path), buildRunOptions({ only }));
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
    const { report } = await runChecks(await openSession(sandbox.path), buildRunOptions({ only }));
    expect(report.notes).toStrictEqual(['An ignore of docs/missing-paths covers b.md: two words']);
});

test('gspot/weakenings takes a reason through an ignore of the rule', async () => {
    const tables = '[[ignore]]\ncheck = "gspot/weakenings"\nrule = "level"\nreason = "the team chose basic"\n';
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([], { level: 'all' }) });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([], { level: 'basic', tables }));
    const only = ['gspot/weakenings'];
    const { report } = await runChecks(await openSession(sandbox.path), buildRunOptions({ only }));
    expect(report.checks).toMatchObject([{ check: 'gspot/weakenings', status: 'passed', findings: [] }]);
    expect(report.notes).toStrictEqual(['An ignore of gspot/weakenings level covers every path: the team chose basic']);
});
