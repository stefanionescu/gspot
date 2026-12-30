import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { readTree } from '#tests/setup/system/files.ts';
import { settingOutputSchema } from '#tests/schemas/setup.ts';
import { REASON_VALUES } from '#tests/config/commands/lookup.ts';
import { SETTING_REASON } from '#tests/config/setup/sandboxes.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runGspot, assertRefusalWithoutWrites } from '#tests/setup/cli/commands.ts';

test("explain shows each scope's default and value naming limit", async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['naming'], {
            level: 'all',
            scopes: [{ path: 'app' }],
            tables: '[scope.naming.swift]\nmax_characters = 38\n',
        }),
        'entry.sh': 'echo example\n',
        'app/entry.sh': 'echo example\n',
    });

    const explained = await runGspot(sandbox.path, ['explain', 'naming.swift.max_characters', '--json']);
    expect(explained.code, explained.stdout + explained.stderr).toBe(0);
    const { scopes } = settingOutputSchema.parse(JSON.parse(explained.stdout));
    expect(scopes.map(({ scope }) => scope)).toStrictEqual(['', 'app']);
    expect(scopes[1]).toMatchObject({ value: 38, default: scopes[0]?.value });
    expect(scopes[0]?.value).toBeNumber();
});

test('explain reads an inherited limits.max_function_lines value and its reason, and writes nothing', async () => {
    await using sandbox = await createGitSandbox({});
    const settings = buildSandboxSettings(['structure'], {
        scopes: [{ path: 'app' }],
        tables: `[limits]\nmax_function_lines = { value = 100, reason = ${JSON.stringify(SETTING_REASON)} }\n`,
    });
    await createFileTree(sandbox.path, { 'gspot.toml': settings, 'app/source.ts': 'export const active = true;\n' });
    const before = await readTree(sandbox.path);
    const explained = await runGspot(sandbox.path, ['explain', 'limits.max_function_lines', '--json']);
    expect(explained.code, explained.stdout + explained.stderr).toBe(0);
    expect(await readTree(sandbox.path)).toStrictEqual(before);
    expect(settingOutputSchema.parse(JSON.parse(explained.stdout))).toMatchObject({
        kind: 'setting',
        setting: 'limits.max_function_lines',
        type: 'number',
        scopes: ['', 'app'].map((scope) => ({
            scope,
            value: 100,
            source: { kind: 'root', name: 'gspot.toml' },
            reason: SETTING_REASON,
        })),
    });
});

test.each([...REASON_VALUES])(
    'explain $key shows the value of each scope and asks for a reason only where the value loosens the default',
    async (row) => {
        await using sandbox = await createGitSandbox({});
        const explanation = 'The sandbox preserves the project convention for this native setting.';
        const separator = row.key.lastIndexOf('.');
        const table = row.key.slice(0, separator);
        const field = row.key.slice(separator + 1);
        const child = row.needsReason ? `{ value = ${row.child}, reason = "${explanation}" }` : row.child;
        const settings = buildSandboxSettings(['naming'], {
            scopes: [{ path: 'app', configurations: [] }],
            tables: `[${table}]\n${field} = ${row.root}\n[scope.${table}]\n${field} = ${child}\n`,
        });
        await createFileTree(sandbox.path, {
            'gspot.toml': settings,
            'app/source.js': 'export const active = true;\n',
        });
        const result = await runGspot(sandbox.path, ['explain', row.key]);
        expect(result.code, result.stdout + result.stderr).toBe(0);
        expect(
            result.stdout.split('\n').filter((line) => /^(?:If you set this value, |Reason on record: )/u.test(line)),
        ).toStrictEqual([
            ...(row.needsReason
                ? [
                      'If you set this value, give a reason: write it as { value = ..., reason = "..." }, or run gspot set with --reason.',
                      `Reason on record: ${explanation}`,
                  ]
                : []),
        ]);
        const reported = await runGspot(sandbox.path, ['explain', row.key, '--json']);
        expect(reported.code, reported.stdout + reported.stderr).toBe(0);
        expect(
            settingOutputSchema
                .parse(JSON.parse(reported.stdout))
                .scopes.map(({ scope, value, source, reason }) => ({ scope, value, source, reason })),
        ).toStrictEqual([
            { scope: '', value: row.value[0], source: { kind: 'root', name: 'gspot.toml' }, reason: undefined },
            {
                scope: 'app',
                value: row.value[1],
                source: { kind: 'scope', name: 'app' },
                reason: row.needsReason ? explanation : undefined,
            },
        ]);
    },
);

test.each([
    { key: 'level', flag: '', configurations: [] },
    { key: 'limits.max_file_lines', flag: ' [--reason "<why>"]', configurations: [] },
    { key: 'spelling.allowed_words', flag: ' --reason "<why>"', configurations: ['spelling'] },
])('explain offers --reason for $key only when the setting can need one', async ({ key, flag, configurations }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(configurations) });
    const result = await runGspot(sandbox.path, ['explain', key]);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).toContain(`Change it: gspot set ${key} <value>${flag}\n`);
});

test('explain shows the default of a path setting joined with the scope, as gspot uses it', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { rules: true, scopes: [{ path: 'web', configurations: ['site'] }] }),
        'web/index.html': '<!doctype html><title>Example</title>\n',
    });
    const explained = await runGspot(sandbox.path, ['explain', 'site.build_folder', '--json']);
    expect(explained.code, explained.stdout + explained.stderr).toBe(0);
    const { scopes } = settingOutputSchema.parse(JSON.parse(explained.stdout));
    expect(scopes.filter((each) => each.scope === 'web')).toStrictEqual([
        { scope: 'web', default: 'web/dist', value: 'web/dist', source: { kind: 'configuration', name: 'site' } },
    ]);
});

test('explain tells you to write a record list by hand, not with gspot set', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], { rules: true, scopes: [{ path: 'app' }] }),
        'index.js': 'export const example = 1;\n',
        'app/index.js': 'export const example = 1;\n',
    });
    const explained = await runGspot(sandbox.path, ['explain', 'import_rule']);
    expect(explained.code, explained.stdout + explained.stderr).toBe(0);
    expect(explained.stdout).toContain(
        'Change it: write [[import_rule]] records by hand in gspot.toml, then run gspot install.',
    );
});

test.each(['basic', 'all'] as const)('set and explain report whether a limit runs at level %s', async (level) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { level }),
        'script.sh': 'printf ready\n',
    });
    const changed = await runGspot(sandbox.path, [
        'set',
        'limits.bash.max_function_lines',
        '50',
        '--reason',
        'The script keeps one operation together.',
    ]);
    expect(changed.code, changed.stdout + changed.stderr).toBe(0);
    const note = 'note     No selected check reads limits.bash.max_function_lines at level basic.';
    const notes = changed.stdout.split('\n').filter((line) => line.includes('No selected check reads'));
    expect(notes).toStrictEqual(level === 'basic' ? [note] : []);
    const machine = await runGspot(sandbox.path, ['explain', 'limits.bash.max_function_lines', '--json']);
    expect(machine.code, machine.stdout + machine.stderr).toBe(0);
    expect(JSON.parse(machine.stdout)).toMatchObject({
        scopes: [
            {
                scope: '',
                readBy: [level === 'basic' ? 'bash/function-size (Level basic turns it off.)' : 'bash/function-size'],
            },
        ],
    });
});

test('explain shows a setting that no scope accepts, such as level, only at the root', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { level: 'all', rules: true, scopes: [{ path: 'docs' }] }),
        'docs/guide.md': '# Guide\n',
    });
    const explained = await runGspot(sandbox.path, ['explain', 'level', '--json']);
    expect(explained.code, explained.stdout + explained.stderr).toBe(0);
    expect(settingOutputSchema.parse(JSON.parse(explained.stdout)).scopes).toMatchObject([
        { scope: '', value: 'all', source: { kind: 'root', name: 'gspot.toml' } },
    ]);
});

test('explain shows the root default of a root-only setting whose configuration only a [[scope]] selects', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { scopes: [{ path: 'ios', configurations: ['swift'] }] }),
        'ios/README.md': '# App\n',
    });
    const explained = await runGspot(sandbox.path, ['explain', 'coverage.swift_target', '--json']);
    expect(explained.code, explained.stdout + explained.stderr).toBe(0);
    expect(settingOutputSchema.parse(JSON.parse(explained.stdout)).scopes).toStrictEqual([
        { scope: '', default: [], value: [], source: { kind: 'configuration', name: 'swift' } },
    ]);
});

test('explain reads a shipped default before init and prints plain command examples', async () => {
    await using sandbox = await createGitSandbox({});
    const result = await runGspot(sandbox.path, ['explain', 'limits.max_file_lines', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(settingOutputSchema.parse(JSON.parse(result.stdout)).scopes).toStrictEqual([
        { scope: '', default: expect.any(Number) as number },
    ]);
    const text = await runGspot(sandbox.path, ['explain', 'limits.max_file_lines']);
    expect(text.stdout).toContain('No gspot.toml here: these are the shipped values\n');
    const rules = await runGspot(sandbox.path, ['explain', 'tools.eslint.rules']);
    expect(rules.code, rules.stdout + rules.stderr).toBe(0);
    expect(rules.stdout).toContain('gspot ignore javascript/eslint --rule \'<rule>\' --reason "<why>"');
    expect(rules.stdout).not.toContain('`');
});

test('explain of a setting stops on a gspot.toml that gspot refuses, and writes nothing', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: '[unknown_table]\nvalue = 1\n' }),
    });
    const failure = await assertRefusalWithoutWrites(sandbox.path, ['explain', 'limits.max_file_lines'], 'settings');
    expect(failure.message).toContain('unknown_table');
});

test('explain sends a naming category that follows its parent to the setting that set takes', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['typescript']) });
    const result = await runGspot(sandbox.path, ['explain', 'naming.typescript.classes.cases']);
    expect(result.stdout).toContain('Change it: gspot set naming.typescript.types.cases\n');
    expect(result.stdout).not.toContain('gspot unset naming.typescript.classes.cases');
    expect(result.stdout).toContain('No selected check reads naming.typescript.classes.cases at level basic.');
});
