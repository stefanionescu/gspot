import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import type { Scope } from '#cli/types/settings.ts';
import { openSession } from '#cli/engine/session.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { getLimit, getTable, selectFormat, listIgnoredRules, buildPathIgnores } from '#cli/settings/tables.ts';

import {
    PATH_ONLY_IGNORE,
    SECRET_SCAN_IGNORE,
    VALUE_REASON_WORDS,
    FOLDER_GLOB_IGNORE,
    FORMAT_SCOPE_SETTINGS,
    NESTED_SCOPE_SETTINGS,
    POSTGRES_SCOPE_SETTINGS,
} from '#tests/config/settings/parse/scopes.ts';

async function readNestedScopes(): Promise<Scope[]> {
    await using sandbox = await createGitSandbox({
        'gspot.toml': NESTED_SCOPE_SETTINGS,
        'entry.sh': 'echo root\n',
        'api/entry.sh': 'echo api\n',
        'api/v1/entry.sh': 'echo v1\n',
        'web/entry.sh': 'echo web\n',
    });

    using session = await openSession(sandbox.path);
    return session.scopes;
}

test('an ignore with a rule and paths turns the rule off in its scope and the scopes below only', async () => {
    const scopes = await readNestedScopes();
    const off = Object.fromEntries(scopes.map((scope) => [scope.path, listIgnoredRules(scope, 'bash/shellcheck')]));
    expect(off).toStrictEqual({ '': [], api: ['SC2086'], 'api/v1': ['SC2086'], web: [] });
});

test('a per-scope limit overrides a root language limit in the scope view', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python'], {
            rules: true,
            tables: '[limits.python]\nmax_file_lines = 300\n[[scope]]\npath = "api"\nlimits.max_file_lines = 100\n',
        }),
        'api/source.py': 'value = 1\n',
    });

    using session = await openSession(sandbox.path);
    const scope = session.scopes.find((scope) => scope.path === 'api')!;
    expect(getLimit(scope.settings, 'max_file_lines', 'python')).toBe(100);
});

test('a SQL function may have 100 code lines, and the other SQL function limits are the general ones', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], { rules: true }),
        'migration.sql': 'CREATE TABLE public.entries (id int);\n',
    });
    using session = await openSession(sandbox.path);
    const { settings } = session.scopes[0]!;
    expect({
        lines: getLimit(settings, 'max_function_lines', 'sql'),
        statements: getLimit(settings, 'max_function_statements', 'sql'),
        nesting: getLimit(settings, 'max_block_nesting', 'sql'),
        parameters: getLimit(settings, 'max_function_parameters', 'sql'),
    }).toStrictEqual({ lines: 100, statements: 30, nesting: 3, parameters: 7 });
});

test('a format override of a scope reaches the tool configs of that scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['format'], FORMAT_SCOPE_SETTINGS),
        'api/source.py': 'value = 1\n',
    });
    using session = await openSession(sandbox.path);
    const scope = session.scopes.find((scope) => scope.path === 'api')!;
    expect(selectFormat(scope.settings.tables.format, ['**/*.py'], 'api').indent_width).toBe(2);
});

test('PostgreSQL client schemas come from Supabase or from gspot.toml', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['postgres'], POSTGRES_SCOPE_SETTINGS),
        'migration.sql': 'CREATE TABLE public.entries (id int);\n',
        'api/migration.sql': 'CREATE TABLE public.entries (id int);\n',
        'authored/migration.sql': 'CREATE TABLE client.entries (id int);\n',
    });

    using session = await openSession(sandbox.path);
    expect(
        session.scopes.map(({ path, settings }) => [path, getTable(settings, 'postgres').client_schemas]),
    ).toStrictEqual([
        ['', []],
        ['api', ['public']],
        ['authored', ['client']],
    ]);
});

test('a rule option named reason is passed on and is not a gspot reason', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml':
            'configurations = ["css"]\n[tools.stylelint.rules]\nselector-class-pattern = ["^[a-z]+$", { reason = false }]\n',
    });
    const { scopes } = await openSession(sandbox.path);
    const rules: unknown = getTable(scopes[0]!.settings, 'tools.stylelint').rules;
    expect(rules).toStrictEqual({ 'selector-class-pattern': ['^[a-z]+$', { reason: false }] });
});

test('a language limit overrides the shared limit in the root and in a child scope', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['python', 'swift'], {
            tables: '[limits]\nmax_function_parameters = 2\n[limits.python]\nmax_function_parameters = { value = 8, reason = "The project API declares eight required parameters." }\n[[scope]]\npath = "api"\n',
        }),
        'source.py': 'value = 1\n',
        'api/source.py': 'value = 2\n',
    });
    using session = await openSession(sandbox.path);
    expect(
        session.scopes.map(({ path, settings }) => ({
            path,
            python: getLimit(settings, 'max_function_parameters', 'python'),
            swift: getLimit(settings, 'max_function_parameters', 'swift'),
            shared: getLimit(settings, 'max_function_parameters'),
        })),
    ).toStrictEqual([
        { path: '', python: 8, swift: 2, shared: 2 },
        { path: 'api', python: 8, swift: 2, shared: 2 },
    ]);
});

test('an ignore without a check applies to every check but a secret scan', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': stringify({ ignore: [PATH_ONLY_IGNORE, SECRET_SCAN_IGNORE] }),
    });
    const { scopes } = await openSession(sandbox.path);
    const selected = scopes[0]!.settings;
    const secretScan = { id: 'secrets/gitleaks-staged', secret_scan: true };
    // Each path is one that the paths of an ignore cover, so only the check of an ignore keeps it from a check.
    const paths = ['generated/client.ts', 'tests/keys.json'];
    const ruff = buildPathIgnores(selected, { id: 'python/ruff' });
    const pushedScan = buildPathIgnores(selected, { ...secretScan, id: 'secrets/gitleaks-pushed' });
    const stagedScan = buildPathIgnores(selected, secretScan);
    expect(paths.flatMap((path) => ruff(path))).toStrictEqual([PATH_ONLY_IGNORE]);
    expect(paths.flatMap((path) => pushedScan(path))).toStrictEqual([]);
    expect(paths.flatMap((path) => stagedScan(path))).toStrictEqual([SECRET_SCAN_IGNORE]);
});

test('an ignore of fixtures/* reaches a file in a folder below fixtures', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': stringify({ ignore: [FOLDER_GLOB_IGNORE] }) });
    const { scopes } = await openSession(sandbox.path);
    const listIgnores = buildPathIgnores(scopes[0]!.settings, { id: 'python/ruff' });
    expect(listIgnores('fixtures/sub/kept.ts')).toStrictEqual([FOLDER_GLOB_IGNORE]);
});

test('a table rule option keeps its value and reason fields', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml':
            'configurations = ["css"]\n[tools.stylelint.rules]\nselector-class-pattern = {value = "^[a-z]+$", reason = "The style rule receives both fields."}\n',
    });
    const { scopes } = await openSession(sandbox.path);
    const rules: unknown = getTable(scopes[0]!.settings, 'tools.stylelint').rules;
    expect(rules).toStrictEqual({
        'selector-class-pattern': { value: '^[a-z]+$', reason: 'The style rule receives both fields.' },
    });
});

test('allowed words named value and reason keep their own reasons', async () => {
    await using sandbox = await createGitSandbox(VALUE_REASON_WORDS.files);
    const { scopes } = await openSession(sandbox.path);
    expect(getTable(scopes[0]!.settings, 'spelling').allowed_words).toStrictEqual(VALUE_REASON_WORDS.words);
});

test('an ignore with paths accepts no finding that names no file, and an ignore with no paths does', async () => {
    const reason = 'The record puts one file back.';
    // An ignore with no paths must name its check. A finding that names no file has the empty path.
    const everywhere = { check: 'python/ruff', reason };
    await using sandbox = await createGitSandbox({
        'gspot.toml': stringify({ ignore: [{ paths: ['**', '!NOTES.md'], reason }, everywhere] }),
    });
    const { scopes } = await openSession(sandbox.path);
    expect(buildPathIgnores(scopes[0]!.settings, { id: 'python/ruff' })('')).toStrictEqual([everywhere]);
});
