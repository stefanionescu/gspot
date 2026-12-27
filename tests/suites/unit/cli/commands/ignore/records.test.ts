import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile, writeFile } from 'node:fs/promises';
import type { TomlTable } from '#cli/types/settings.ts';
import { runReportSchema } from '#cli/schemas/engine.ts';
import { parse, stringify } from '@decimalturn/toml-patch';
import { FAKE_TOOL } from '#tests/setup/system/programs.ts';
import { REFUSAL_FILES } from '#tests/config/commands/edits.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runGspot, assertRefusalWithoutWrites } from '#tests/setup/cli/commands.ts';
import { BASH_SYNTAX_CHECK, buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { APP_RULE_FILES, IMPORT_RULE_TABLE } from '#tests/config/configurations/general/gspot/weakenings.ts';

test('ignore of an unknown check exits 2, names the close check, and leaves gspot.toml byte for byte', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash']),
        'entry.sh': 'echo example\n',
    });
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        ['ignore', 'bash/shelcheck', '--reason', 'The sample check name is misspelled.'],
        'arguments',
    );
    expect(failure.message).toBe('There is no check called bash/shelcheck. Did you mean bash/shellcheck?');
});

test.each([
    {
        selection: 'no scope selects',
        settings: {},
        message: 'sql/sqlfluff belongs to sql, which no scope selects. Run gspot add sql.',
    },
    {
        selection: 'only a [[scope]] with no folder selects',
        message: 'db selects sql for sql/sqlfluff. Restore the missing folder db or change its scope in gspot.toml.',
        settings: { scopes: [{ path: 'db', configurations: ['sql'] }] },
    },
])(
    'ignore of a check that $selection exits 2, names its configuration, and leaves gspot.toml byte for byte',
    async ({ settings, message }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['bash'], settings),
            'entry.sh': 'echo example\n',
        });
        const failure = await assertRefusalWithoutWrites(
            sandbox.path,
            ['ignore', 'sql/sqlfluff', '--reason', 'The dumps keep their spacing.'],
            'arguments',
        );
        expect(failure.message).toBe(message);
    },
);

test('ignore merges matching paths, keeps different reasons apart, and a record without paths covers the scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { tables: BASH_SYNTAX_CHECK }),
        'a.sh': 'echo a\n',
        'b.sh': 'echo b\n',
        'other.sh': 'echo other\n',
    });

    const reason = 'Generated samples repeat on purpose.';
    const commandArguments = ['ignore', 'bash/shellcheck', '--rule', 'SC2312'];
    for (const [paths, explanation] of [
        [['a.sh'], reason],
        [['b.sh', 'a.sh'], reason],
        [['other.sh'], 'Another cause.'],
    ] as const) {
        const result = await runGspot(sandbox.path, [
            ...commandArguments,
            '--reason',
            explanation,
            ...paths.flatMap((path) => ['--paths', path]),
        ]);
        expect(result.code, result.stdout + result.stderr).toBe(0);
    }
    const settingsPath = join(sandbox.path, 'gspot.toml');
    expect((parse(await readFile(settingsPath, 'utf8')) as TomlTable)['ignore']).toStrictEqual([
        { check: 'bash/shellcheck', rule: 'SC2312', paths: ['a.sh', 'b.sh'], reason },
        { check: 'bash/shellcheck', rule: 'SC2312', paths: ['other.sh'], reason: 'Another cause.' },
    ]);
    const everywhere = await runGspot(sandbox.path, [...commandArguments, '--reason', reason]);
    expect(everywhere.code, everywhere.stdout + everywhere.stderr).toBe(0);
    expect((parse(await readFile(settingsPath, 'utf8')) as TomlTable)['ignore']).toStrictEqual([
        { check: 'bash/shellcheck', rule: 'SC2312', reason },
        { check: 'bash/shellcheck', rule: 'SC2312', paths: ['other.sh'], reason: 'Another cause.' },
    ]);
});

test('ignore gives a weakening its reason through a rule, and refuses the whole check', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const reason = ['--reason', 'The team moves to level all after the release.'];
    const named = await runGspot(sandbox.path, ['ignore', 'gspot/weakenings', '--rule', 'level', ...reason]);
    expect(named.code, named.stdout + named.stderr).toBe(0);
    const refused = await runGspot(sandbox.path, ['ignore', 'gspot/weakenings', ...reason, '--json']);
    expect(refused.code).toBe(2);
    expect(JSON.parse(refused.stdout)).toMatchObject({ error: 'arguments' });
    const written = parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable;
    expect(written['ignore']).toMatchObject([{ check: 'gspot/weakenings', rule: 'level' }]);
});

test.each([
    {
        check: 'javascript/eslint',
        rule: 'no-consolee',
        message: 'gspot does not know rule no-consolee of javascript/eslint.',
    },
    {
        check: 'bash/shfmt',
        rule: 'indent',
        message:
            'gspot cannot ignore one lint rule of bash/shfmt. Leave out --rule, and give --paths to ignore the check for those files.',
    },
])('ignore refuses rule $rule of $check and writes nothing', async ({ check, rule, message }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript', 'bash']),
        'source.js': 'export const count = 1;\n',
        '.gspot/node_modules/eslint/package.json': '{"exports":{"./use-at-your-own-risk":"./rules.cjs"}}',
        '.gspot/node_modules/eslint/rules.cjs': 'exports.builtinRules = new Map();',
    });
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        ['ignore', check, '--rule', rule, '--reason', 'The generated source needs this exception.'],
        'arguments',
    );
    expect(failure.message).toBe(message);
});

test('ignore takes the fingerprint of one finding of a command check whose findings name no rule', async () => {
    const report = JSON.stringify([
        { file: 'source.txt', message: 'A token.', id: 'kept' },
        { file: 'source.txt', message: 'A token.', id: 'accepted' },
    ]);
    const check = {
        id: 'project/tokens',
        stage: 'commit',
        paths: ['source.txt'],
        output: { format: 'json', fields: { file: 'file', message: 'message', fingerprint: 'id' } },
        command: [...FAKE_TOOL, '--stdout', report, '--exit', '1'],
    };
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: stringify({ command_check: [check] }) }),
        'source.txt': 'Input.\n',
    });
    const reason = ['--reason', 'The token is a test value.'];
    const ignored = await runGspot(sandbox.path, ['ignore', 'project/tokens', '--rule', 'accepted', ...reason]);
    expect(ignored.code, ignored.stdout + ignored.stderr).toBe(0);
    const result = await runGspot(sandbox.path, ['check', '--only', 'project/tokens', '--json']);
    const fingerprints = runReportSchema
        .parse(JSON.parse(result.stdout))
        .checks.flatMap(({ findings }) => findings.map(({ fingerprint }) => fingerprint));
    expect(fingerprints).toStrictEqual(['kept']);
});

test('ignore accepts a rule of a plugin that exports only an import entry', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript', 'astro']),
        'source.js': 'export const count = 1;\n',
        '.gspot/node_modules/eslint-plugin-astro/package.json':
            '{"type":"module","exports":{".":{"types":"./index.d.mts","import":"./index.mjs"}}}',
        '.gspot/node_modules/eslint-plugin-astro/index.mjs':
            'export default { rules: { "no-set-html-directive": { meta: { docs: { description: "Disallow set:html." } } } } };\n',
    });
    const rule = 'astro/no-set-html-directive';
    const reason = 'The page renders sanitized Markdown.';
    const result = await runGspot(sandbox.path, ['ignore', 'javascript/eslint', '--rule', rule, '--reason', reason]);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    const written = parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable;
    expect(written['ignore']).toStrictEqual([{ check: 'javascript/eslint', rule, reason }]);
});

test('ignore refuses a one-letter reason without writing', async () => {
    await using sandbox = await createGitSandbox(REFUSAL_FILES);
    await assertRefusalWithoutWrites(sandbox.path, ['ignore', '--paths', 'vendor/**', '--reason', 'x'], 'arguments');
});

test('accepting the printed import ID leaves the second permission visible', async () => {
    const check = 'gspot/weakenings';
    const settings = buildSandboxSettings([], { tables: IMPORT_RULE_TABLE });
    await using sandbox = await createGitSandbox({ ...APP_RULE_FILES, 'gspot.toml': settings }, { commit: true });
    const changed = settings.replace('name = "core"', 'name = "core"\ncan_import = ["store", "app"]');
    await writeFile(join(sandbox.path, 'gspot.toml'), changed);
    const command = ['check', '--only', check, '--json'];
    const first = await runGspot(sandbox.path, command);
    expect(first.code, first.stdout + first.stderr).toBe(1);
    const report = runReportSchema.parse(JSON.parse(first.stdout));
    const id = report.checks[0]?.findings[0]?.fingerprint;
    expect(id).toBe('import-rule:core->store');
    const ignore = ['ignore', check, '--reason', 'Store calls only', '--rule'];
    const refusal = await assertRefusalWithoutWrites(sandbox.path, [...ignore, 'import-rule'], 'arguments');
    expect(refusal.message).toContain('change ID');
    const accepted = await runGspot(sandbox.path, [...ignore, id!]);
    expect(accepted.code, accepted.stdout + accepted.stderr).toBe(0);
    const again = await runGspot(sandbox.path, command);
    expect(again.code, again.stdout + again.stderr).toBe(1);
    expect(runReportSchema.parse(JSON.parse(again.stdout)).checks).toMatchObject([
        { check, status: 'failed', findings: [{ fingerprint: 'import-rule:core->app' }] },
    ]);
});
