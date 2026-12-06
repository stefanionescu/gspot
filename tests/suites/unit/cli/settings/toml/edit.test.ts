import { join } from 'node:path';
import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import { writeFile } from 'node:fs/promises';
import { buildSettings } from '#cli/settings/parse.ts';
import type { GspotError } from '#cli/system/errors.ts';
import type { TomlTable } from '#cli/types/settings.ts';
import { matchFields } from '#tests/setup/cli/matchers.ts';
import { readSettingsFile } from '#cli/settings/toml/file.ts';
import { settingsSchema } from '#cli/schemas/settings/file.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import { setKey, removeKey, addScopeTable, removeUnknownKeys, buildEditedSettings } from '#cli/settings/toml/edit.ts';

import {
    IGNORE_EDIT,
    LIST_LAYOUTS,
    SEMGREP_IGNORE,
    CRLF_IGNORE_EDIT,
    INITIAL_SETTINGS,
    SCOPE_SETTING_WRITES,
} from '#tests/config/settings/parse/text.ts';

test('an edit writes the new ignore as a table and keeps the authored comment', async () => {
    await using sandbox = await testdir();
    const path = join(sandbox.path, 'gspot.toml');
    await writeFile(path, IGNORE_EDIT.before);
    const edit = readSettingsFile(sandbox.path);
    setKey(edit.table, 'ignore', [SEMGREP_IGNORE]);
    const proposed = buildEditedSettings(sandbox.path, edit);
    expect(proposed.text).toBe(IGNORE_EDIT.after);
    await writeFile(path, proposed.text);
    const unchanged = readSettingsFile(sandbox.path);
    setKey(unchanged.table, 'ignore', [SEMGREP_IGNORE]);
    expect(buildEditedSettings(sandbox.path, unchanged).changed).toBe(false);
});

test('an edit of a CRLF gspot.toml writes the new ignore with CRLF lines', async () => {
    await using sandbox = await testdir({ 'gspot.toml': CRLF_IGNORE_EDIT.before });
    const edit = readSettingsFile(sandbox.path);
    setKey(edit.table, 'ignore', [SEMGREP_IGNORE]);
    expect(buildEditedSettings(sandbox.path, edit).text).toBe(CRLF_IGNORE_EDIT.after);
});

test('setting a nested key, then deleting it, removes the empty table', async () => {
    await using sandbox = await testdir();
    const path = join(sandbox.path, 'gspot.toml');
    await writeFile(path, INITIAL_SETTINGS);
    const addedEdit = readSettingsFile(sandbox.path);
    setKey(addedEdit.table, 'limits.bash.max_file_lines', 100);
    const written = buildEditedSettings(sandbox.path, addedEdit).text;
    expect(written).toBe(`${INITIAL_SETTINGS}\n[limits]\nbash = { max_file_lines = 100 }\n`);
    await writeFile(path, written);
    const removedEdit = readSettingsFile(sandbox.path);
    removeKey(removedEdit.table, 'limits.bash.max_file_lines');
    const removed = buildEditedSettings(sandbox.path, removedEdit).text;
    expect(removed).toBe(INITIAL_SETTINGS);
});

test('removeUnknownKeys deletes the keys that no setting offers and returns them', () => {
    const table: TomlTable = { level: 'all', postgres: { assume_in_transaction: false }, tool_timeout_seconds: 600 };
    const removed = removeUnknownKeys(
        table,
        buildSettings(settingsSchema.parse(table), table),
        buildAvailableSettings([], 'basic'),
    );
    expect(removed).toStrictEqual(['postgres.assume_in_transaction']);
    expect(table).toStrictEqual({ level: 'all', tool_timeout_seconds: 600 });
});

test.each([...SCOPE_SETTING_WRITES])(
    'a scope setting written into %s loads with the settings already there',
    async (_form, scope) => {
        await using sandbox = await testdir();
        await writeFile(join(sandbox.path, 'gspot.toml'), `${INITIAL_SETTINGS}[[scope]]\npath = "api"\n${scope}\n`);
        const edit = readSettingsFile(sandbox.path);
        setKey(addScopeTable(edit.table, 'api'), 'limits.max_function_lines', 20);
        const result = buildEditedSettings(sandbox.path, edit);
        expect(result.settings.scopes.get('api')?.limits).toMatchObject({
            max_file_lines: 100,
            max_function_lines: 20,
        });
        await writeFile(join(sandbox.path, 'gspot.toml'), result.text);
        expect(readSettingsFile(sandbox.path).table['scope']).toMatchObject([
            { path: 'api', limits: { max_file_lines: 100, max_function_lines: 20 } },
        ]);
    },
);

test('an invalid edit reports the setting at its line in the edited gspot.toml', async () => {
    await using sandbox = await testdir();
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        `${INITIAL_SETTINGS}# Authored limits.\n[limits]\nmax_file_lines = 100\n`,
    );
    const invalid = readSettingsFile(sandbox.path);
    setKey(invalid.table, 'limits.max_function_lines', 'long');
    expect(() => buildEditedSettings(sandbox.path, invalid)).toThrow(
        matchFields<GspotError>({
            name: 'GspotError',
            code: 'arguments',
            message: expect.stringMatching(/^gspot\.toml:5: limits\.max_function_lines: /u) as string,
        }),
    );
});

test('reordering keys does not change the file', async () => {
    await using sandbox = await testdir();
    const source = `${INITIAL_SETTINGS}level = "all"\n`;
    await writeFile(join(sandbox.path, 'gspot.toml'), source);
    const edit = readSettingsFile(sandbox.path);
    const configurations = edit.table['configurations'];
    delete edit.table['configurations'];
    edit.table['configurations'] = configurations;
    const result = buildEditedSettings(sandbox.path, edit);
    expect(result.text).toBe(source);
});

test.each([...LIST_LAYOUTS])(
    'an edit writes a new list longer than format.print_width one item per line, indented by $name, as Taplo does',
    async ({ source, expected }) => {
        await using sandbox = await testdir({ 'gspot.toml': source });
        const edit = readSettingsFile(sandbox.path);
        setKey(edit.table, 'naming.banned_words', ['alpha', 'beta']);
        setKey(edit.table, 'test_files', ['generated/first/**', 'generated/second/**']);
        expect(buildEditedSettings(sandbox.path, edit).text).toBe(expected);
    },
);
