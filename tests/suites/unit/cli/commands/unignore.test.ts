import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import type { TomlTable } from '#cli/types/settings.ts';
import { parse, stringify } from '@decimalturn/toml-patch';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runGspot, assertRefusalWithoutWrites } from '#tests/setup/cli/commands.ts';

test('unignore of a rule with no matching ignore reports no change', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['bash']) });
    const result = await runGspot(sandbox.path, ['unignore', 'bash/shellcheck', '--rule', 'SC2086', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
        changed: false,
        summary: 'No change: rule SC2086 of bash/shellcheck has no matching ignore.',
    });
});

test('unignore --paths counts the paths it removes and the ignores it updates, and keeps other rules', async () => {
    const selected = { check: 'bash/shellcheck', rule: 'SC2086' };
    const first = { ...selected, reason: 'Keep word splitting.', paths: ['a.sh', 'b.sh'] };
    const second = { ...selected, reason: 'Keep the expansion.', paths: ['b.sh', 'c.sh'] };
    const other = { check: 'bash/shellcheck', rule: 'SC2034', reason: 'Read by sourcing.', paths: ['b.sh'] };
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { tables: stringify({ ignore: [first, second, other] }) }),
        'a.sh': 'echo a\n',
        'b.sh': 'echo b\n',
        'c.sh': 'echo c\n',
    });
    const result = await runGspot(sandbox.path, [
        'unignore',
        'bash/shellcheck',
        '--rule',
        'SC2086',
        '--paths',
        'b.sh',
        '--json',
    ]);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
        summary: 'Removed 2 paths from 2 ignores of rule SC2086 of bash/shellcheck for b.sh.',
    });
    const contents = (parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable)['ignore'];
    expect(contents).toStrictEqual([{ ...first, paths: ['a.sh'] }, { ...second, paths: ['c.sh'] }, other]);
});

test('unignore --paths names the rule of an ignore that covers every path, and the printed command removes it', async () => {
    const everywhere = { check: 'bash/shellcheck', rule: 'SC2086', reason: 'Word splitting is intentional here.' };
    const fileIgnore = {
        check: 'bash/shellcheck',
        rule: 'SC2034',
        paths: ['a.sh'],
        reason: 'Read by sourcing scripts.',
    };
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { tables: stringify({ ignore: [everywhere, fileIgnore] }) }),
        'a.sh': 'echo a\n',
    });
    const removedPath = await runGspot(sandbox.path, ['unignore', 'bash/shellcheck', '--paths', 'a.sh', '--json']);
    expect(removedPath.code, removedPath.stdout + removedPath.stderr).toBe(0);
    expect(JSON.parse(removedPath.stdout)).toMatchObject({
        changed: true,
        summary: 'Removed 1 ignore of bash/shellcheck for a.sh.',
        notes: expect.arrayContaining([
            'The ignore of rule SC2086 of bash/shellcheck covers every path, so --paths removes nothing from it. Run gspot unignore bash/shellcheck --rule SC2086 to remove it.',
        ]) as string[],
    });
    const path = join(sandbox.path, 'gspot.toml');
    const after = await readFile(path, 'utf8');
    expect((parse(after) as TomlTable)['ignore']).toStrictEqual([everywhere]);
    const unchanged = await runGspot(sandbox.path, ['unignore', 'bash/shellcheck', '--paths', 'a.sh', '--json']);
    expect(unchanged.code, unchanged.stdout + unchanged.stderr).toBe(0);
    expect(await readFile(path, 'utf8')).toBe(after);
    expect(JSON.parse(unchanged.stdout)).toMatchObject({
        changed: false,
        summary:
            'No change. The ignore of rule SC2086 of bash/shellcheck covers every path, so --paths removes nothing from it. Run gspot unignore bash/shellcheck --rule SC2086 to remove it.',
    });
    const removed = await runGspot(sandbox.path, ['unignore', 'bash/shellcheck', '--rule', 'SC2086']);
    expect(removed.code, removed.stdout + removed.stderr).toBe(0);
    const settings = parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable;
    expect(settings['ignore']).toBeUndefined();
});

test('unignore --paths on an ignore of a whole check names no rule', async () => {
    const everywhere = { check: 'bash/shellcheck', reason: 'The scripts are generated.' };
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { tables: stringify({ ignore: [everywhere] }) }),
        'a.sh': 'echo a\n',
    });
    const result = await runGspot(sandbox.path, ['unignore', 'bash/shellcheck', '--paths', 'a.sh', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    const settings = parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable;
    expect(settings['ignore']).toStrictEqual([everywhere]);
    expect(JSON.parse(result.stdout)).toMatchObject({
        changed: false,
        summary:
            'No change. The ignore of bash/shellcheck covers every path, so --paths removes nothing from it. Run gspot unignore bash/shellcheck to remove it.',
    });
});

test('unignore --paths from a subfolder removes only the repository-relative path', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], {
            tables: stringify({
                ignore: [
                    {
                        check: 'bash/shellcheck',
                        rule: 'SC2086',
                        paths: ['app/entry.sh', 'entry.sh'],
                        reason: 'The scripts deliberately split words.',
                    },
                ],
            }),
        }),
        'entry.sh': 'echo root\n',
        'app/entry.sh': 'echo app\n',
    });
    const result = await runGspot(join(sandbox.path, 'app'), [
        'unignore',
        'bash/shellcheck',
        '--rule',
        'SC2086',
        '--paths',
        'entry.sh',
        '--json',
    ]);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
        changed: true,
    });
    const settings = parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable;
    expect(settings['ignore']).toStrictEqual([
        {
            check: 'bash/shellcheck',
            rule: 'SC2086',
            paths: ['entry.sh'],
            reason: 'The scripts deliberately split words.',
        },
    ]);
});

test('a bare unignore exits 2, names --paths, and keeps every ignore', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            tables: `[[ignore]]
paths = ["data/**"]
reason = "Product facts copy the packaging."
`,
        }),
        'data/facts.txt': 'facts\n',
    });
    const refusal = await assertRefusalWithoutWrites(sandbox.path, ['unignore'], 'arguments');
    expect(refusal.message).toContain("gspot unignore --paths '<path>'");
});

test('unignore deletes an ignore of a check that no scope selects', async () => {
    const ignore = { check: 'sql/sqlfluff', reason: 'The dumps keep their spacing.' };
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { tables: stringify({ ignore: [ignore] }) }),
        'entry.sh': 'echo example\n',
    });
    const result = await runGspot(sandbox.path, ['unignore', 'sql/sqlfluff']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    const written = await readFile(join(sandbox.path, 'gspot.toml'), 'utf8');
    expect(parse(written)).not.toHaveProperty('ignore');
});

test.each([String.raw`../a\?b.txt`, join('..', 'other', String.raw`a\?b.txt`)])(
    'unignore refuses %s outside the repository without editing the settings',
    async (path) => {
        await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
        const failure = await assertRefusalWithoutWrites(sandbox.path, ['unignore', '--paths', path], 'arguments');
        expect(failure.message).toContain('outside this repository');
    },
);

test('unignore resolves native folders before an escaped filename', async () => {
    const name = String.raw`a\?b.txt`;
    const paths = [`app/${name}`];
    const tables = stringify({ ignore: [{ paths, reason: 'Example fixtures' }] });
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([], { tables }) });
    const path = join(sandbox.path, 'app', name);
    const result = await runGspot(sandbox.path, ['unignore', '--paths', path]);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    const written = await readFile(join(sandbox.path, 'gspot.toml'), 'utf8');
    expect(parse(written)).not.toHaveProperty('ignore');
});

test('unignore refuses two spellings then removes just the explicit literal from a subfolder', async () => {
    const wildcard = 'a?b.txt';
    const literal = String.raw`a\?b.txt`;
    const check = 'structure/lone-files';
    const paths = [wildcard, literal].map((name) => `app/${name}`);
    const tables = stringify({ ignore: [{ check, paths, reason: 'Example fixtures' }] });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables }),
        'app/other.txt': 'Other',
    });
    const commandArguments = ['unignore', check, '--paths'];
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        [...commandArguments, `app/${wildcard}`],
        'arguments',
    );
    for (const path of paths) expect(failure.message).toContain(path);
    const cwd = join(sandbox.path, 'app');
    const result = await runGspot(cwd, [...commandArguments, literal]);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    const file = join(sandbox.path, 'gspot.toml');
    expect(parse(await readFile(file, 'utf8'))).toMatchObject({ ignore: [{ paths: [paths[0]] }] });
    const last = await runGspot(cwd, [...commandArguments, wildcard]);
    expect(last.code, last.stdout + last.stderr).toBe(0);
    expect(parse(await readFile(file, 'utf8'))).not.toHaveProperty('ignore');
});
