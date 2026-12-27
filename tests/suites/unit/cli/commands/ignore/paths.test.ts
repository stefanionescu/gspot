import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { unlink, readFile } from 'node:fs/promises';
import type { TomlTable } from '#cli/types/settings.ts';
import { parse, stringify } from '@decimalturn/toml-patch';
import { isWindows } from '#tests/setup/system/platform.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runGspot, assertRefusalWithoutWrites } from '#tests/setup/cli/commands.ts';

test('repeated --paths keeps commas literal and leaves the following check positional from a subfolder', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'input,one.txt': 'Root input.\n',
        'app/input,one.txt': 'First input.\n',
        'app/second.txt': 'Second input.\n',
    });
    const cwd = join(sandbox.path, 'app');
    const ignored = await runGspot(cwd, [
        'ignore',
        '--paths',
        'input,one.txt',
        'structure/lone-files',
        '--paths',
        'second.txt',
        '--reason',
        'These samples deliberately contain one file each.',
    ]);
    expect(ignored.code, ignored.stdout + ignored.stderr).toBe(0);
    const settingsPath = join(sandbox.path, 'gspot.toml');
    const saved = parse(await readFile(settingsPath, 'utf8')) as TomlTable;
    expect(saved['ignore']).toMatchObject([
        { check: 'structure/lone-files', paths: ['app/input,one.txt', 'app/second.txt'] },
    ]);
});

test('ignore run in a subfolder reads a --paths value that leaves that folder from the folder', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'app/web/page.txt': 'Page.\n',
        'scripts/a.ts': 'export const value = 1;\n',
    });
    const ignored = await runGspot(join(sandbox.path, 'app/web'), [
        'ignore',
        'structure/lone-files',
        '--paths',
        '../../scripts/a.ts',
        '--reason',
        'These samples deliberately contain one file each.',
    ]);
    expect(ignored.code, ignored.stdout + ignored.stderr).toBe(0);
    const saved = parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable;
    expect(saved['ignore']).toMatchObject([{ check: 'structure/lone-files', paths: ['scripts/a.ts'] }]);
});

test.each([
    { folder: '.', written: '!(generated)/**' },
    { folder: 'src', written: 'src/!(generated)/**' },
])(
    'ignore run in $folder reads an extglob path that starts with !( as a glob there, not as an exclusion',
    async ({ folder, written }) => {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([]),
            'src/notes/input.txt': 'Input.\n',
        });
        const ignored = await runGspot(join(sandbox.path, folder), [
            'ignore',
            'structure/lone-files',
            '--paths',
            '!(generated)/**',
            '--reason',
            'These samples deliberately contain one file each.',
        ]);
        expect(ignored.code, ignored.stdout + ignored.stderr).toBe(0);
        const saved = parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable;
        expect(saved['ignore']).toMatchObject([{ check: 'structure/lone-files', paths: [written] }]);
    },
);

test.each([
    {
        path: 'bash/shellcheck',
        message: '--paths bash/shellcheck names a check. Give the check as a positional argument.',
    },
    {
        path: 'missing/**',
        message: "--paths 'missing/**' matches no repository file. Name an existing file, folder, or matching glob.",
    },
    {
        path: 'source.txt/[draft]',
        message:
            "--paths 'source.txt/[draft]' matches no repository file. Name an existing file, folder, or matching glob.",
    },
])('ignore refuses --paths $path and writes nothing', async ({ path, message }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            tables: stringify({
                command_check: [{ id: 'project/sample', command: ['true'], stage: 'commit', paths: ['source.txt'] }],
            }),
        }),
        'source.txt': 'Input.\n',
        'bash/shellcheck': 'A file that shares a check name.\n',
    });
    const failure = await assertRefusalWithoutWrites(
        sandbox.path,
        ['ignore', '--paths', path, '--reason', 'Generated samples stay outside lint checks.'],
        'arguments',
    );
    expect(failure.message).toBe(message);
});

test.each(
    [
        { folder: '{a,b}', sibling: 'b', selector: String.raw`\{a\,b\}` },
        { folder: '[ab]', sibling: 'b', selector: String.raw`\[ab\]` },
        { folder: '@(b)', sibling: 'b', selector: String.raw`\@\(b\)` },
        { folder: 'a|b', sibling: 'b', selector: String.raw`a\|b` },
        { folder: '@(a|b)', sibling: 'b', selector: String.raw`\@\(a\|b\)` },
    ].filter(({ folder }) => !isWindows || !folder.includes('|')),
)(
    'ignore keeps only the sibling finding next to $folder and unignore works after deletion',
    async ({ folder, sibling, selector }) => {
        const target = `${folder}/example.sql`;
        const other = `app/${sibling}/example.sql`;
        const text = 'SELECT 1 = ANY($2);\n';
        const reason = 'Deliberate syntax error';
        const check = 'sql/keywords';
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['sql'], { tables: '[sql]\ndialect = "postgres"\n' }),
            [`app/${target}`]: text,
            [other]: text,
        });
        const cwd = join(sandbox.path, 'app');
        const result = await runGspot(cwd, ['ignore', check, '--paths', target, '--reason', reason]);
        expect(result.code, result.stdout + result.stderr).toBe(0);
        const file = join(sandbox.path, 'gspot.toml');
        expect(parse(await readFile(file, 'utf8'))).toMatchObject({
            ignore: [{ check, reason, paths: [`app/${selector}/example.sql`] }],
        });
        const visible = await runGspot(cwd, ['check', '--only', check, '--json']);
        expect(visible.code, visible.stdout + visible.stderr).toBe(1);
        expect(JSON.parse(visible.stdout)).toMatchObject({
            checks: [{ check, status: 'failed', findings: [{ file: other, rule: 'keyword-bracket', line: 1 }] }],
        });
        await unlink(join(cwd, target));
        const removed = await runGspot(cwd, ['unignore', check, '--paths', target]);
        expect(removed.code, removed.stdout + removed.stderr).toBe(0);
        expect(parse(await readFile(file, 'utf8'))).not.toHaveProperty('ignore');
    },
);

test.each(['*', '?'])('ignore preserves %s as a wildcard when only ordinary files match', async (token) => {
    const pattern = `a${token}b.txt`;
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'acb.txt': 'One.\n',
        'adb.txt': 'Two.\n',
    });
    const result = await runGspot(sandbox.path, [
        'ignore',
        'structure/lone-files',
        '--reason',
        'Test data',
        '--paths',
        pattern,
    ]);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    const written = await readFile(join(sandbox.path, 'gspot.toml'), 'utf8');
    expect(parse(written)).toMatchObject({ ignore: [{ paths: [pattern] }] });
});

test.skipIf(isWindows).each(['*', '?'])(
    'a literal %s and a matching sibling require an explicit selector',
    async (token) => {
        const name = `a${token}b.txt`;
        const literal = `a\\${token}b.txt`;
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings([]),
            [name]: 'One.\n',
            'acb.txt': 'Two.\n',
        });
        const commandArguments = ['ignore', 'structure/lone-files', '--reason', 'Test data', '--paths'];
        const failure = await assertRefusalWithoutWrites(sandbox.path, [...commandArguments, name], 'arguments');
        expect(failure.message).toContain(literal);
        expect(failure.message).toContain('acb.txt');
        const explicit = await runGspot(sandbox.path, [...commandArguments, literal]);
        expect(explicit.code, explicit.stdout + explicit.stderr).toBe(0);
        const written = await readFile(join(sandbox.path, 'gspot.toml'), 'utf8');
        expect(parse(written)).toMatchObject({
            ignore: [{ paths: [literal] }],
        });
    },
);
