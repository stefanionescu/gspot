import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { test, expect } from 'bun:test';
import { parseSettings } from '#cli/settings/parse.ts';
import { runGspot } from '#tests/setup/cli/commands.ts';
import { readTree } from '#tests/setup/system/files.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { listRemovedConfigurations } from '#cli/settings/scopes.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { SCOPE_REMOVALS, API_LANGUAGE_REASON, EXCLUDED_CONFIGURATION_SETTINGS } from '#tests/config/commands/edits.ts';

test.each([...SCOPE_REMOVALS])('remove bash --scope $scope: $name', async ({ settings, files, scope, expected }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': settings, ...files });
    const result = await runGspot(sandbox.path, [
        'remove',
        'bash',
        '--scope',
        scope,
        '--reason',
        API_LANGUAGE_REASON,
        '--json',
    ]);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(result.stderr).toBe('');
    expect(JSON.parse(result.stdout)).toMatchObject({ changed: true });
    const written = parseSettings(readFileSync(join(sandbox.path, SETTINGS_FILE), 'utf8'), sandbox.path);
    expect({ ...written, scopes: Object.fromEntries(written.scopes) }).toMatchObject(expected);
    expect(listRemovedConfigurations(written)).toStrictEqual([{ name: 'bash', scope, reason: API_LANGUAGE_REASON }]);
});

test('remove refuses a dependency required by a parent configuration and leaves all files unchanged', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['markdown'], {
            scopes: [
                { path: 'api', configurations: ['typescript'] },
                { path: 'api/child', configurations: ['bash'] },
            ],
        }),
        'api/entry.ts': 'export const VALUE = 1;\n',
        'api/child/entry.sh': 'echo child\n',
    });
    const before = await readTree(sandbox.path);
    const result = await runGspot(sandbox.path, [
        'remove',
        'javascript',
        '--scope',
        'api/child',
        '--reason',
        API_LANGUAGE_REASON,
        '--json',
    ]);
    expect(result.code, result.stdout + result.stderr).toBe(2);
    expect(JSON.parse(result.stdout)).toMatchObject({
        error: 'arguments',
        message:
            'Cannot remove javascript: typescript requires javascript. Remove typescript first, or keep javascript.',
    });
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});

test.each([
    {
        name: 'the root does not list a configuration of a child scope',
        settings: buildSandboxSettings(['typescript'], { scopes: [{ path: 'api', configurations: ['bash'] }] }),
        target: ['bash'],
        commit: true,
    },
    {
        name: 'a scope excludes the configuration that a root selection requires',
        settings: EXCLUDED_CONFIGURATION_SETTINGS,
        target: ['javascript', '--scope', 'api'],
        commit: false,
    },
])('remove leaves the files unchanged when $name', async ({ settings, target, commit }) => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': settings, 'api/entry.sh': 'echo api\n' }, { commit });
    const before = await readTree(sandbox.path);
    const result = await runGspot(sandbox.path, ['remove', ...target, '--reason', API_LANGUAGE_REASON, '--json']);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ changed: false });
    expect(result.stderr).toBe('');
    expect(await readTree(sandbox.path)).toStrictEqual(before);
});

test.each([
    { rootSelected: true, case: 'retains' },
    { rootSelected: false, case: 'deletes' },
])('remove $case the shared dialect after removing SQL', async ({ rootSelected }) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(rootSelected ? ['sql'] : [], {
            scopes: [{ path: 'db', configurations: ['sql'] }],
            tables: '[sql]\ndialect = "postgres"\n',
        }),
        'db/show.sql': 'SELECT 1;\n',
    });
    const result = await runGspot(sandbox.path, [
        'remove',
        'sql',
        ...(rootSelected ? [] : ['--scope', 'db']),
        '--reason',
        'The SQL files moved to a different project.',
        '--json',
    ]);
    expect(result.code, result.stdout + result.stderr).toBe(0);
    const settings = readFileSync(join(sandbox.path, SETTINGS_FILE), 'utf8');
    expect(settings.includes('dialect = "postgres"')).toBe(rootSelected);
    expect(result.stdout.includes('Removed settings sql.dialect')).toBe(!rootSelected);
});
