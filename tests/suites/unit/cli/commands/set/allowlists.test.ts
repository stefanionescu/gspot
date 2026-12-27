import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { readFile } from 'node:fs/promises';
import { parse } from '@decimalturn/toml-patch';
import { findValueAt } from '#cli/system/tables.ts';
import type { TomlTable } from '#cli/types/settings.ts';
import { SETTING_REASON } from '#tests/config/setup/sandboxes.ts';
import { settingsListOutputSchema } from '#tests/schemas/setup.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { runGspot, assertRefusalWithoutWrites } from '#tests/setup/cli/commands.ts';

test('set refuses site.allowed_unlisted_pages without --reason, and set and unset keep its reason through list edits', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript', 'site'], { level: 'all' }),
        'entry.ts': 'export const port = 8080;\n',
    });
    const key = 'site.allowed_unlisted_pages';
    const refused = await runGspot(sandbox.path, ['set', key, 'account/index.html', '--json']);
    expect(refused.code, refused.stdout + refused.stderr).toBe(2);
    expect(JSON.parse(refused.stdout)).toMatchObject({
        error: 'arguments',
        message: expect.stringContaining('Add --reason') as string,
    });
    for (const commandArguments of [
        ['set', key, 'account/index.html', 'admin/index.html', '--reason', SETTING_REASON],
        ['unset', key, 'account/index.html'],
    ]) {
        const result = await runGspot(sandbox.path, commandArguments);
        expect(result.code, result.stdout + result.stderr).toBe(0);
    }
    const contents = parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable;
    const saved = findValueAt(contents, ['site', 'allowed_unlisted_pages']);
    expect(saved).toStrictEqual({ value: ['admin/index.html'], reason: SETTING_REASON });
});

test('site.allowed_unlisted_pages set in one scope keeps the root value, and unset gives the scope the inherited value again', async () => {
    const key = 'site.allowed_unlisted_pages';
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['typescript', 'site'], {
            level: 'all',
            tables: `${key} = { value = ["admin/index.html"], reason = ${JSON.stringify(SETTING_REASON)} }\n[[scope]]\npath = "app"\n[[scope]]\npath = "sibling"\n`,
        }),
        'entry.ts': 'export const port = 8080;\n',
        'app/entry.ts': 'export const port = 8081;\n',
        'sibling/entry.ts': 'export const port = 8082;\n',
    });
    const changed = await runGspot(sandbox.path, [
        'set',
        key,
        'account/index.html',
        '--scope',
        'app',
        '--reason',
        SETTING_REASON,
    ]);
    expect(changed.code, changed.stdout + changed.stderr).toBe(0);
    const saved = parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable;
    expect(findValueAt(saved, ['site', 'allowed_unlisted_pages'])).toMatchObject({
        value: ['admin/index.html'],
        reason: SETTING_REASON,
    });
    const restored = await runGspot(sandbox.path, ['unset', key, '--scope', 'app']);
    expect(restored.code, restored.stdout + restored.stderr).toBe(0);
    const listed = await runGspot(sandbox.path, ['list', 'settings', '--json']);
    expect(listed.code, listed.stdout + listed.stderr).toBe(0);
    expect(
        settingsListOutputSchema
            .parse(JSON.parse(listed.stdout))
            .settings.filter((row) => row.setting === key)
            .map(({ value }) => value),
    ).toStrictEqual([['dist/admin/index.html'], ['app/dist/admin/index.html'], ['sibling/dist/admin/index.html']]);
});

test.each(['licenses.allowed', 'docker.allowed_registries'])(
    'set requires and stores a reason for disabling %s',
    async (key) => {
        const name = key.split('.', 1)[0]!;
        await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings([name]) });
        const commandArguments = ['set', key, '[]'];
        const failure = await assertRefusalWithoutWrites(sandbox.path, commandArguments, 'arguments');
        expect(failure.message).toContain('--reason');
        const result = await runGspot(sandbox.path, [...commandArguments, '--reason', SETTING_REASON]);
        expect(result.code, result.stdout + result.stderr).toBe(0);
        const written = parse(await readFile(join(sandbox.path, 'gspot.toml'), 'utf8')) as TomlTable;
        expect(findValueAt(written, key.split('.'))).toStrictEqual({ value: [], reason: SETTING_REASON });
    },
);
