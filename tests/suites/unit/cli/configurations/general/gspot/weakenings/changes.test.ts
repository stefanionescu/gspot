import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { stringify } from '@decimalturn/toml-patch';
import { commitAll } from '#tests/setup/system/git.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runSandboxCheck, runSandboxChecks } from '#tests/setup/cli/checks.ts';
import { APP_RULE_FILES, IMPORT_RULE_TABLE } from '#tests/config/setup/configurations.ts';

import {
    DOT_FOLDER_RULE_FILES,
    DOT_FOLDER_RULE_TABLES,
    SHADOWED_IMPORT_RULE_TABLES,
} from '#tests/config/configurations/general/gspot/weakenings.ts';

async function listWeakeningRules(root: string): Promise<Array<string | undefined>> {
    const findings = await runSandboxCheck(root, 'gspot/weakenings');
    return findings.map(({ rule }) => rule);
}

test.each([
    {
        name: 'a lower level',
        base: buildSandboxSettings([], { level: 'all' }),
        head: buildSandboxSettings([], { level: 'basic' }),
        rules: ['level'],
    },
    {
        name: 'hooks turned off',
        base: buildSandboxSettings([], { tables: '[hooks]\nenabled = true\n' }),
        head: buildSandboxSettings([]),
        rules: ['hooks'],
    },
    {
        name: 'rule files turned off',
        base: buildSandboxSettings([], { rules: true }),
        head: buildSandboxSettings([]),
        rules: ['rule-files'],
    },
    {
        name: 'a configuration dropped from the list',
        base: buildSandboxSettings(['docs']),
        head: buildSandboxSettings([]),
        rules: ['configuration'],
    },
    {
        name: 'a limit raised with no reason',
        base: buildSandboxSettings([], { tables: '[limits]\nmax_file_lines = 100\n' }),
        head: buildSandboxSettings([], { tables: '[limits]\nmax_file_lines = 200\n' }),
        rules: ['setting'],
    },
])('gspot/weakenings reports $name', async ({ base, head, rules }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': base }, { commit: true });
    await writeFile(join(sandbox.path, 'gspot.toml'), head);
    expect(await listWeakeningRules(sandbox.path)).toStrictEqual([...rules]);
});

test.each([
    {
        name: 'an import rule that gains a can_import entry at the head is a weakening',
        head: IMPORT_RULE_TABLE.replace('can_import = ["core"]', 'can_import = ["core", "store"]'),
        changes: ['The import rule "app" may import "store", with no reason.'],
    },
    {
        name: 'an import rule that moves below others may import them, which is a weakening',
        head: `${IMPORT_RULE_TABLE.slice(IMPORT_RULE_TABLE.indexOf('[[import_rule]]\nname = "store"'))}\n${IMPORT_RULE_TABLE.slice(0, IMPORT_RULE_TABLE.indexOf('[[import_rule]]\nname = "store"'))}`,
        changes: [
            'The import rule "core" may import "store", with no reason.',
            'The import rule "core" may import "app", with no reason.',
        ],
    },
    {
        name: 'an import rule that gains a path at the head is a weakening',
        head: IMPORT_RULE_TABLE.replace('paths = ["src/app/**"]', 'paths = ["src/app/**", "scripts/**"]'),
        changes: ['The import rule "app" covers scripts/**, with no reason.'],
    },
    {
        name: 'an import rule removed at the head is a weakening',
        head: IMPORT_RULE_TABLE.slice(0, IMPORT_RULE_TABLE.indexOf('[[import_rule]]\nname = "app"')),
        changes: ['The import rule "app" goes, with no reason.'],
    },
    {
        name: 'an import rule added at the head and unchanged rules are no weakening',
        head: `${IMPORT_RULE_TABLE}\n[[import_rule]]\nname = "main"\npaths = ["src/main.ts"]\n`,
        changes: [],
    },
])('$name', async ({ head, changes }) => {
    await using sandbox = await createGitSandbox({
        ...APP_RULE_FILES,
        'gspot.toml': buildSandboxSettings([], { tables: IMPORT_RULE_TABLE }),
    });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([], { tables: head }));
    const findings = await runSandboxCheck(sandbox.path, 'gspot/weakenings');
    expect(findings.map(({ rule, message }) => ({ rule, message }))).toStrictEqual(
        changes.map((change) => ({ rule: 'import-rule', message: expect.stringContaining(change) as string })),
    );
});

test.each([
    {
        name: 'removing an import rule that owns no file, because a rule above owns its files, is no weakening',
        files: APP_RULE_FILES,
        tables: SHADOWED_IMPORT_RULE_TABLES,
        rules: [],
    },
    {
        name: 'removing the import rule of a dot folder below a rule of its parent is a weakening',
        files: DOT_FOLDER_RULE_FILES,
        tables: DOT_FOLDER_RULE_TABLES,
        rules: ['import-rule'],
    },
])('$name', async ({ files, tables, rules }) => {
    await using sandbox = await createGitSandbox({ ...files, 'gspot.toml': buildSandboxSettings([], { tables }) });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([], { tables: IMPORT_RULE_TABLE }));
    expect(await listWeakeningRules(sandbox.path)).toStrictEqual([...rules]);
});

test('an entry removed from javascript.import_boundaries is a weakening, and an added one is not', async () => {
    const base = '[javascript]\nimport_boundaries = ["src/features/*", "src/pages/*"]\n';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], { tables: base }),
    });
    commitAll(sandbox.path);
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        buildSandboxSettings(['javascript'], { tables: base.replace('"src/pages/*"', '"src/widgets/*"') }),
    );
    const findings = await runSandboxCheck(sandbox.path, 'gspot/weakenings');
    expect(findings.map(({ rule, message }) => ({ rule, message }))).toStrictEqual([
        { rule: 'import-rule', message: expect.stringContaining('src/pages/*') as string },
    ]);
});

test('rule options that leave out a shipped key are a weakening', async () => {
    const options = '[tools.eslint.rules]\n"unicorn/consistent-boolean-name" = [{ checkFunctions = "never" }]\n';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all' }),
    });
    commitAll(sandbox.path);
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        buildSandboxSettings(['javascript'], { level: 'all', tables: options }),
    );
    const findings = await runSandboxCheck(sandbox.path, 'gspot/weakenings');
    expect(findings.map(({ rule, message }) => ({ rule, message }))).toStrictEqual([
        { rule: 'rule-options', message: expect.stringContaining('prefixes') as string },
    ]);
});

test('rule options that change a shipped key are a weakening, and options that repeat every shipped key are not', async () => {
    const repeated =
        '[tools.eslint.rules]\n"n/no-unpublished-import" = [{ ignoreTypeImport = true, allowModules = ["bun"] }]\n';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all' }),
    });
    commitAll(sandbox.path);
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        buildSandboxSettings(['javascript'], { level: 'all', tables: repeated }),
    );
    expect(await listWeakeningRules(sandbox.path)).toStrictEqual([]);
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        buildSandboxSettings(['javascript'], {
            level: 'all',
            tables: repeated.replace('ignoreTypeImport = true', 'ignoreTypeImport = false'),
        }),
    );
    expect(await listWeakeningRules(sandbox.path)).toStrictEqual(['rule-options']);
});

test('a rule file excluded at the head is a weakening', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([], { rules: true }) });
    commitAll(sandbox.path);
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        buildSandboxSettings([], { rules: true, tables: '[rule_files]\nexclude = [".gspot/rules/TESTING.md"]\n' }),
    );
    expect(await listWeakeningRules(sandbox.path)).toStrictEqual(['rule-files']);
});

test('gspot/weakenings reports a scope that goes while its folder stays', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { scopes: [{ path: 'kept', configurations: ['docs'] }] }),
        'kept/a.md': '# A\n',
    });
    commitAll(sandbox.path);
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([]));
    expect(await listWeakeningRules(sandbox.path)).toStrictEqual(['configuration']);
});

test('a scope limit raised without a reason is reported with its scope', async () => {
    const base = buildSandboxSettings([], {
        tables: `[[scope]]
path = "app"
[scope.limits]
max_file_lines = 100
`,
    });
    await using sandbox = await createGitSandbox({ 'gspot.toml': base, 'app/a.md': '# A\n' }, { commit: true });
    await writeFile(join(sandbox.path, 'gspot.toml'), base.replace('= 100', '= 200'));
    const findings = await runSandboxCheck(sandbox.path, 'gspot/weakenings');
    expect(findings.map(({ rule, message }) => ({ rule, message }))).toStrictEqual([
        { rule: 'setting', message: expect.stringContaining('app') as string },
    ]);
});

test.each([
    { rule: 'import-rule', targets: ['store', 'app'] },
    { rule: 'import-rule:core->store', targets: ['app'] },
])('an approval of $rule cannot authorize another import', async ({ rule, targets }) => {
    const base = buildSandboxSettings([], { tables: IMPORT_RULE_TABLE });
    await using sandbox = await createGitSandbox({ ...APP_RULE_FILES, 'gspot.toml': base }, { commit: true });
    const head = IMPORT_RULE_TABLE.replace('name = "core"', 'name = "core"\ncan_import = ["store", "app"]');
    const tables =
        head + stringify({ ignore: [{ check: 'gspot/weakenings', rule, reason: 'Store calls are allowed' }] });
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings([], { tables }));
    const { report } = await runSandboxChecks(sandbox.path, { only: ['gspot/weakenings'] });
    expect(report.checks).toMatchObject([{ check: 'gspot/weakenings', status: 'failed' }]);
    const findings = report.checks[0]!.findings;
    expect(findings.map(({ rule: category, fingerprint }) => ({ category, fingerprint }))).toStrictEqual(
        targets.map((name) => ({ category: 'import-rule', fingerprint: `import-rule:core->${name}` })),
    );
    expect(findings.at(-1)?.help).toContain('import-rule:core->app');
});

test('the old level supplies the baseline for a newly written coverage limit', async () => {
    await using sandbox = await createGitSandbox(
        { 'gspot.toml': buildSandboxSettings(['pytest'], { level: 'all' }) },
        { commit: true },
    );
    const tables = '[coverage]\nmin_line_percent = 60\n';
    await writeFile(join(sandbox.path, 'gspot.toml'), buildSandboxSettings(['pytest'], { level: 'basic', tables }));
    const findings = await runSandboxCheck(sandbox.path, 'gspot/weakenings');
    expect(findings.map(({ rule }) => rule)).toStrictEqual(['level', 'setting']);
    expect(findings[1]?.message).toContain('coverage.min_line_percent moves from 80 to 60');
});
