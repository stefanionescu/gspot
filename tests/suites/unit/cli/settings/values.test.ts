import { join } from 'node:path';
import { test, expect } from 'bun:test';
import { createFileTree } from 'testdirs';
import { writeFile } from 'node:fs/promises';
import { getTable } from '#cli/settings/tables.ts';
import { stringify } from '@decimalturn/toml-patch';
import { openSession } from '#cli/engine/session.ts';
import { parseSettings } from '#cli/settings/parse.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { validateKeys } from '#cli/settings/validation/keys.ts';
import { getSettingValue } from '#cli/settings/values/inherit.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { joinSettingPaths, buildArgumentPaths } from '#cli/settings/values/paths.ts';
import { POSTGRES_ORIGIN, PURGECSS_SAFELIST_TABLES } from '#tests/config/settings/parse/scopes.ts';

test('an empty PurgeCSS safelist is inherited, and a scope value applies to its children', async () => {
    await using sandbox = await createGitSandbox({});
    await createFileTree(sandbox.path, {
        'gspot.toml': buildSandboxSettings(['site'], { level: 'all', tables: PURGECSS_SAFELIST_TABLES }),
        'index.html': '<!doctype html><title>Site</title>',
        'app/index.html': '<!doctype html><title>App</title>',
        'app/deep/index.html': '<!doctype html><title>Deep</title>',
        'sibling/index.html': '<!doctype html><title>Sibling</title>',
    });
    using inherited = await openSession(sandbox.path);
    expect(
        inherited.scopes.map(({ path, configurations }) => [path, configurations.some(({ name }) => name === 'site')]),
    ).toStrictEqual([
        ['', true],
        ['app', true],
        ['app/deep', true],
        ['sibling', false],
    ]);
    for (const path of ['', 'app', 'app/deep']) {
        const scope = inherited.scopes.find((scope) => scope.path === path)!;
        expect(getTable(scope.settings, 'site').allowed_classes).toStrictEqual([]);
    }
    const overridden = PURGECSS_SAFELIST_TABLES.replace(
        'path = "app"\n',
        'path = "app/"\nsite.allowed_classes = { value = ["keep"], reason = "The reviewed stylesheet keeps its dynamic selectors." }\n',
    );
    await writeFile(
        join(sandbox.path, 'gspot.toml'),
        buildSandboxSettings(['site'], { level: 'all', tables: overridden }),
    );
    using session = await openSession(sandbox.path);
    expect(
        session.scopes
            .filter(({ path }) => path !== 'sibling')
            .map(({ path, settings }) => [path, getTable(settings, 'site').allowed_classes]),
    ).toStrictEqual([
        ['', []],
        ['app', ['keep']],
        ['app/deep', ['keep']],
    ]);
});

test('a root list replaces configuration defaults, and a scope list adds to the root list', () => {
    using sandbox = createTemporaryFolder();
    const naming = readConfigurations().get('naming')!;
    const configurations = [naming];
    for (const [index, terms] of [['dispatcher'], ['dispatcher', 'orchestrator']].entries()) {
        configurations.push({
            ...naming,
            name: `naming-${String(index)}`,
            defaults: { 'naming.banned_words': terms },
        });
    }
    const defaults = buildAvailableSettings(configurations, 'basic');
    const unwritten = parseSettings(buildSandboxSettings(['naming']), sandbox.path);
    expect(getSettingValue(defaults, unwritten, 'naming.banned_words', '')?.value).toStrictEqual([
        'dispatcher',
        'orchestrator',
    ]);
    const settings = parseSettings(
        buildSandboxSettings(['naming'], {
            rules: true,
            tables: '[naming]\nbanned_words = ["dispatcher", "manager"]\n[[scope]]\npath = "api"\nnaming.banned_words = ["handler"]\n',
        }),
        sandbox.path,
    );
    expect(getSettingValue(defaults, settings, 'naming.banned_words', '')?.value).toStrictEqual([
        'dispatcher',
        'manager',
    ]);
    expect(getSettingValue(defaults, settings, 'naming.banned_words', 'api')?.value).toStrictEqual([
        'dispatcher',
        'manager',
        'handler',
    ]);
    expect(
        validateKeys(defaults, settings, new Map([['api', defaults]]), buildAvailableSettings([], 'basic')),
    ).toStrictEqual([]);
});

test('a first list written in a scope replaces the shipped default for that scope and its children', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['supabase'], {
            tables: '[[scope]]\npath = "app"\nsupabase.schemas = ["api"]\n',
        }),
        'app/deep/schema.sql': '',
    });
    const { settings, scopes } = await openSession(sandbox.path);
    const [, app] = scopes;
    for (const scope of ['app', 'app/deep'])
        expect(getSettingValue(app!.availableSettings, settings, 'supabase.schemas', scope)?.value).toStrictEqual([
            'api',
        ]);
});

test.each([
    {
        name: 'a glob of a scope whose folder holds brackets escapes the folder',
        key: 'test_files',
        value: ['e2e/**'],
        scopePath: 'sites/[brand]',
        joined: [String.raw`sites/\[brand\]/e2e/**`],
    },
    {
        name: 'a source path of a scope whose folder holds brackets keeps the folder as written',
        key: 'postgres.migrations_folder',
        value: 'db',
        scopePath: 'sites/[brand]',
        joined: 'sites/[brand]/db',
    },
    {
        name: 'a glob exclusion of a scope whose folder holds parentheses keeps the exclusion in front',
        key: 'test_files',
        value: ['!dist/**'],
        scopePath: '(app)',
        joined: [String.raw`!\(app\)/dist/**`],
    },
])('$name', ({ key, value, scopePath, joined }) => {
    expect(joinSettingPaths(key, value, scopePath)).toStrictEqual(joined);
});

test("a written false overrides a configuration's true default", async () => {
    const source = buildSandboxSettings(['postgres'], { rules: true });
    await using sandbox = await createGitSandbox({ 'gspot.toml': source });
    using initial = await openSession(sandbox.path);
    expect(
        getSettingValue(initial.scopes[0]!.availableSettings, initial.settings, 'postgres.assume_in_transaction', ''),
    ).toMatchObject({ value: true, origin: POSTGRES_ORIGIN });
    await writeFile(join(sandbox.path, 'gspot.toml'), `${source}[postgres]\nassume_in_transaction = false\n`);
    using corrected = await openSession(sandbox.path);
    expect(
        getSettingValue(
            corrected.scopes[0]!.availableSettings,
            corrected.settings,
            'postgres.assume_in_transaction',
            '',
        ),
    ).toMatchObject({ value: false, origin: { kind: 'root', name: 'gspot.toml' } });
});

test('an inherited default names the configuration that declares it', async () => {
    await using sandbox = await createGitSandbox({ 'gspot.toml': buildSandboxSettings(['supabase'], { rules: true }) });
    const { settings, scopes } = await openSession(sandbox.path);
    expect(getSettingValue(scopes[0]!.availableSettings, settings, 'sql.dialect', '')).toMatchObject({
        origin: POSTGRES_ORIGIN,
    });
});

test.each([
    { written: 'a general limit', tables: '[limits]\nmax_function_lines = 59\n', expected: 'the shipped value' },
    {
        written: 'a general and a Bash limit',
        tables: '[limits]\nmax_function_lines = 59\n[limits.bash]\nmax_function_lines = { value = 50, reason = "Long installers." }\n',
        expected: 50,
    },
])('with $written in gspot.toml, the Bash function limit is $expected', async ({ tables, expected }) => {
    await using shipped = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { rules: true }),
        'run.sh': '',
    });
    using defaults = await openSession(shipped.path);
    const shippedLimit = getSettingValue(
        defaults.scopes[0]!.availableSettings,
        defaults.settings,
        'limits.bash.max_function_lines',
        '',
    )?.value;
    expect(shippedLimit).toBeNumber();
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['bash'], { rules: true, tables }),
        'run.sh': '',
    });
    const { settings, scopes } = await openSession(sandbox.path);
    const available = scopes[0]!.availableSettings;
    expect({
        general: getSettingValue(available, settings, 'limits.max_function_lines', '')?.value,
        bash: getSettingValue(available, settings, 'limits.bash.max_function_lines', '')?.value,
    }).toStrictEqual({ general: 59, bash: typeof expected === 'number' ? expected : shippedLimit });
});

test("a scope's rules keep other rules and replace all options of the same rule", async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['css'], {
            rules: true,
            tables: '[tools.stylelint.rules]\nselector-max-id = 0\ncolor-named = ["never", { severity = "error" }]\n[[scope]]\npath = "app"\nconfigurations = []\ntools.stylelint.rules.color-named = ["always-where-possible"]\n',
        }),
        'app/site.css': '',
    });
    const { settings, scopes } = await openSession(sandbox.path);
    const [root, app] = scopes;
    expect(getSettingValue(app!.availableSettings, settings, 'tools.stylelint.rules', 'app')?.value).toStrictEqual({
        'selector-max-id': 0,
        'color-named': ['always-where-possible'],
    });
    expect(getSettingValue(root!.availableSettings, settings, 'tools.stylelint.rules', '')?.value).toStrictEqual({
        'selector-max-id': 0,
        'color-named': ['never', { severity: 'error' }],
    });
});

test.each(['implicit', 'explicit', 'empty', 'custom'])(
    'test files extend the %s root in children and grandchildren',
    async (root) => {
        const defaults = buildAvailableSettings([], 'basic').defaults.get('test_files')!.value as string[];
        expect(defaults).toContain('**/*.test.*');
        const sources: Record<string, string[]> = { empty: [], custom: ['spec/**'] };
        const patterns = sources[root] ?? defaults;
        const tables = stringify({
            ...(root !== 'implicit' && { test_files: patterns }),
            scope: [
                { path: 'pkg', test_files: ['extra/**', '!extra/skip/**'] },
                { path: 'pkg/api', test_files: ['unit/**'] },
                { path: 'pkg/ui', test_files: [] },
            ],
        });
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['javascript'], { tables }),
            'pkg/api/start.js': 'export {};\n',
            'pkg/ui/start.js': 'export {};\n',
        });
        using session = await openSession(sandbox.path);
        const child = [...patterns, 'pkg/extra/**', '!pkg/extra/skip/**'];
        const paths = session.scopes.map((scope) => scope.settings.test_files);
        expect(paths).toStrictEqual([patterns, child, [...child, 'pkg/api/unit/**'], child]);
        const isMatch = buildPathMatcher(paths[2]!);
        expect(isMatch('pkg/api/start.test.js')).toBe(root === 'implicit' || root === 'explicit');
        expect(isMatch('pkg/extra/start.js')).toBe(true);
        expect(isMatch('pkg/extra/skip/start.js')).toBe(false);
        expect(isMatch('pkg/api/unit/start.js')).toBe(true);
        expect(isMatch('pkg/ui/unit/start.js')).toBe(false);
    },
);

test.each([
    { general: 90, sql: 90, bash: 90 },
    { general: 140, sql: 140, bash: 140 },
    { general: 290, sql: 290, bash: 140 },
    { general: 2500, sql: 2000, bash: 140 },
])(
    'a general cap of $general keeps stricter language limits until a language is set',
    async ({ general, sql, bash }) => {
        const tables = stringify({
            limits: { max_file_lines: { value: general, reason: 'Source maps.' } },
            scope: [
                { path: 'app', limits: { sql: { max_file_lines: { value: 2100, reason: 'Generated catalog.' } } } },
            ],
        });
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['bash', 'sql'], { tables }),
            'app/init.sql': 'SELECT 1;\n',
        });
        using session = await openSession(sandbox.path);
        const [root, app] = session.scopes;
        expect(getTable(root!.settings, 'limits').sql?.max_file_lines).toBe(sql);
        expect(getTable(root!.settings, 'limits').bash?.max_file_lines).toBe(bash);
        expect(
            getSettingValue(app!.availableSettings, session.settings, 'limits.sql.max_file_lines', 'app'),
        ).toMatchObject({
            value: 2100,
            reason: 'Generated catalog.',
            origin: { kind: 'scope', name: 'app' },
        });
    },
);

test.each([
    { explicit: true, case: 'with a written default' },
    { explicit: false, case: 'with an implicit default' },
])('page exceptions follow the site build folder $case', async ({ explicit }) => {
    const site = { build_folder: 'public', ...(explicit && { allowed_unlisted_pages: ['404.html'] }) };
    const tables = stringify({ site, scope: [{ path: 'app', site: { build_folder: 'out' } }, { path: 'other' }] });
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['site'], { tables }),
        'app/index.md': 'App',
        'other/index.md': 'Other',
    });
    using session = await openSession(sandbox.path);
    expect(session.scopes.map((scope) => getTable(scope.settings, 'site').allowed_unlisted_pages)).toStrictEqual([
        ['public/404.html'],
        ['app/out/404.html'],
        ['other/public/404.html'],
    ]);
});

test('a literal prefix keeps a pattern suffix, an exclusion and a pure glob separate', async () => {
    await using sandbox = await createGitSandbox({ 'app/{a,b}/one.ts': '', 'app/{a,b}/two.ts': '' });
    expect(
        buildArgumentPaths(sandbox.path, join(sandbox.path, 'app'), ['{a,b}/*.ts', '!{a,b}/two.ts', '{x,y}/a?.ts']),
    ).toStrictEqual([String.raw`app/\{a\,b\}/*.ts`, String.raw`!app/\{a\,b\}/two.ts`, 'app/{x,y}/a?.ts']);
});
