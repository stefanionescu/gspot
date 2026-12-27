import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { parse } from '@decimalturn/toml-patch';
import { stat, readFile } from 'node:fs/promises';
import { openSession } from '#cli/engine/session.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { MANAGED_KEYS_NOTE } from '#cli/config/commands/edits.ts';
import { writeEveryGeneratedFile } from '#cli/generation/write.ts';
import { settingsEditOutputSchema } from '#tests/schemas/setup.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { BUN_SCANNER_SETTINGS } from '#tests/config/setup/sandboxes.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runGspot, assertRefusalWithoutWrites } from '#tests/setup/cli/commands.ts';

test('unset of an item of a setting that is not a list or a table exits 2, names the plain unset, and writes nothing', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const failure = await assertRefusalWithoutWrites(sandbox.path, ['unset', 'level', 'extra'], 'arguments');
    expect(failure.message).toBe('level is not a list or a table, so it takes no items. Run gspot unset level.');
});

test('unset of a value that starts with a dash names the -- separator', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const refused = await runGspot(sandbox.path, ['unset', 'naming.banned_words', '-foo']);
    expect(refused.code).toBe(2);
    expect(refused.stderr).toContain('To pass a value that starts with -, put -- before it.');
});

test('unset says when an empty list turns a check off', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['licenses'], { tables: '[licenses]\nallowed = ["MIT"]\n' }),
    });
    const unset = await runGspot(sandbox.path, ['unset', 'licenses.allowed', '--json']);
    expect(unset.code, unset.stdout + unset.stderr).toBe(0);
    expect(settingsEditOutputSchema.parse(JSON.parse(unset.stdout)).notes).toContain(
        'This turns off licenses/allowed.',
    );
});

test('unset configurations names the commands that change that list', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([]) });
    const failure = await assertRefusalWithoutWrites(sandbox.path, ['unset', 'configurations'], 'arguments');
    expect(failure.message).toContain('gspot add or gspot remove');
});

test('unset removes the scanner setting and keeps bunfig.toml', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], {
            tables: BUN_SCANNER_SETTINGS,
        }),
        'bun.lock': '{"lockfileVersion":1,"workspaces":{},"packages":{}}',
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    const previous = await readFile(join(sandbox.path, 'bunfig.toml'), 'utf8');
    const unset = await runGspot(sandbox.path, ['unset', 'dependencies.bun_scanner']);
    expect(unset.code, unset.stdout + unset.stderr).toBe(0);
    expect(unset.stdout).toContain(MANAGED_KEYS_NOTE);
    const settings = await readFile(join(sandbox.path, 'gspot.toml'), 'utf8');
    expect(parse(settings)).not.toHaveProperty('dependencies.bun_scanner');
    expect(await readFile(join(sandbox.path, 'bunfig.toml'), 'utf8')).toBe(previous);
    using reopened = await openSession(sandbox.path);
    await writeEveryGeneratedFile(reopened, openFileSystem(sandbox.path));
    expect(await readFile(join(sandbox.path, 'bunfig.toml'), 'utf8')).toBe(previous);
});

test('a settings edit while gspot manages the scanner adds no note about unmanaged keys', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([], { tables: BUN_SCANNER_SETTINGS }),
        'bun.lock': '{"lockfileVersion":1,"workspaces":{},"packages":{}}',
    });
    using session = await openSession(sandbox.path);
    await writeEveryGeneratedFile(session, openFileSystem(sandbox.path));
    const result = await runGspot(sandbox.path, ['set', 'level', 'all']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).not.toContain(MANAGED_KEYS_NOTE);
});

test('a settings edit that leaves the scanner of the repository alone adds no note about unmanaged keys', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings([]),
        'bunfig.toml': '[install.security]\nscanner = "@socketsecurity/bun-security-scanner"\n',
        'bun.lock': '{"lockfileVersion":1,"workspaces":{},"packages":{}}',
    });
    const result = await runGspot(sandbox.path, ['set', 'level', 'basic']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.stdout).not.toContain(MANAGED_KEYS_NOTE);
});

test.each([
    ['naming.banned_words', '[naming]\nbanned_words = ["retained"]\n'],
    ['spelling.allowed_words', '[spelling.allowed_words]\nNebulix = "The product name keeps the vendor spelling."\n'],
])('unset identifies an absent item of %s without changing the settings', async (key, tables) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([], { tables }) });
    const path = join(sandbox.path, 'gspot.toml');
    const before = await readFile(path, 'utf8');
    const result = await runGspot(sandbox.path, ['unset', key, 'zzz', '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({
        changed: false,
        summary: expect.stringContaining('zzz') as string,
    });
    expect(await readFile(path, 'utf8')).toBe(before);
});

test('an unset value can repair missing files and the second run leaves all files alone', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['sql', 'typescript']),
        'a.sql': 'SELECT 1;\n',
    });
    const commandArguments = ['unset', 'limits.max_file_lines', '--json'];
    const first = await runGspot(sandbox.path, commandArguments);
    expect(first.code, first.stdout + first.stderr).toBe(0);
    const repaired = settingsEditOutputSchema.parse(JSON.parse(first.stdout));
    expect(repaired.changed).toBe(false);
    expect(repaired.summary).toContain('The setting was already unset.');
    expect(repaired.summary).not.toContain('No change');
    expect(repaired.written).toContain('.editorconfig');
    const path = join(sandbox.path, 'gspot.toml');
    const before = await stat(path);
    const repeat = await runGspot(sandbox.path, commandArguments);
    expect(await stat(path)).toMatchObject({ ino: before.ino, mtimeMs: before.mtimeMs, mode: before.mode });
    expect(repeat.code, repeat.stdout + repeat.stderr).toBe(0);
    expect(settingsEditOutputSchema.parse(JSON.parse(repeat.stdout))).toMatchObject({
        written: [],
        deleted: [],
        updated: [],
        changed: false,
        summary: 'No change. The setting was already unset. limits.max_file_lines uses its inherited value.',
    });
});
