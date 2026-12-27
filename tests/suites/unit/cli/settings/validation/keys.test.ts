import { test, expect } from 'bun:test';
import { stringify } from '@decimalturn/toml-patch';
import { parseSettings } from '#cli/settings/parse.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { validateKeys } from '#cli/settings/validation/keys.ts';
import type { AvailableSettings } from '#cli/types/settings.ts';
import { getSettingValue } from '#cli/settings/values/inherit.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import { createTemporaryFolder } from '#cli/system/files/temporary.ts';
import { buildSandboxSettings, validateSettingsText } from '#tests/setup/cli/settings.ts';

import {
    CONFLICT_MESSAGE,
    INVALID_MARKDOWNLINT_NAMES,
    SCOPE_CONFIGURATION_SETTINGS,
} from '#tests/config/settings/validation/keys.ts';

const sqlConfiguration = readConfigurations().get('sql') as Configuration;

const conflictingSettings: AvailableSettings = buildAvailableSettings(
    [sqlConfiguration, { ...sqlConfiguration, name: 'alternate-sql', defaults: { 'sql.dialect': 'postgres' } }],
    'basic',
);

test.each(INVALID_MARKDOWNLINT_NAMES)('markdownlint refuses $name at its rule key', ({ name, value }) => {
    expect(
        validateSettingsText(
            stringify({ configurations: ['markdown'], tools: { markdownlint: { rules: { [name]: value } } } }),
        ),
    ).toStrictEqual([
        `gspot.toml:4: tools.markdownlint.rules.${name}: Name a rule by its ID, such as MD024 = { siblings_only = false }. This table holds rule options only.`,
    ]);
});

test('a licenses table with no licenses configuration stops with the command that adds it', () => {
    const text = '[licenses]\nallowed = ["MIT"]\n';
    expect(validateSettingsText(text)).toStrictEqual([
        'gspot.toml:2: licenses.allowed: licenses.allowed belongs to licenses, which no scope selects. Run gspot add licenses.',
    ]);
    expect(validateSettingsText(`configurations = ["licenses"]\n${text}`)).toStrictEqual([]);
});

test('the release age can be written at the root and cannot be written in a scope', () => {
    expect(validateSettingsText('[dependencies]\nmin_release_age_days = 30\n')).toStrictEqual([]);
    expect(
        validateSettingsText('[[scope]]\npath = "api"\n[scope.dependencies]\nmin_release_age_days = 30\n'),
    ).toStrictEqual([
        expect.stringMatching(
            /^gspot\.toml:4: scope\.0\.dependencies\.min_release_age_days: Write dependencies\.min_release_age_days at the root\./u,
        ) as string,
    ]);
});

test.each([
    { text: '[ci]\nenable = true\n', where: 'gspot.toml:2: ci.enable: ', suggestion: 'Did you mean ci.enabled?' },
    {
        text: '[tools.markdownlnt]\nrules = {}\n',
        where: 'gspot.toml:1: tools.markdownlnt: ',
        suggestion: 'Did you mean markdownlint?',
    },
])('an unknown key under $text names the closest key or table that exists', ({ text, where, suggestion }) => {
    const errors = validateSettingsText(text);
    expect(errors).toStrictEqual([expect.stringContaining(suggestion) as string]);
    expect(errors[0]).toStartWith(where);
});

test.each([...SCOPE_CONFIGURATION_SETTINGS])('$name', ({ text, errors: starts }) => {
    const errors = validateSettingsText(text);
    expect(errors).toHaveLength(starts.length);
    for (const [index, start] of starts.entries()) expect(errors[index]).toStartWith(start);
});

test.each(['ordinary', 'constructor'])(
    'rule keys named like object properties are checked like any other key (%j)',
    (key) => {
        const errors = validateSettingsText(
            `configurations = ["commits"]\n[tools.commitlint.rules]\n"${key}" = ["invalid"]\n`,
        );
        expect(errors).toHaveLength(1);
        expect(errors[0]).toStartWith(
            `gspot.toml:3: tools.commitlint.rules.${key}: There is no commitlint rule called ${key}.`,
        );
    },
);

test('tools.commitlint.rules refuses type-enum and names commits.types', () => {
    const text = 'configurations = ["commits"]\n[tools.commitlint.rules]\ntype-enum = ["always", ["feat"]]\n';
    expect(validateSettingsText(text)).toStrictEqual([
        'gspot.toml:3: tools.commitlint.rules.type-enum: gspot writes the options of type-enum from commits.types. Change that setting instead: gspot set commits.types <value>, with --reason when you raise it.',
    ]);
});

test('two configurations with different defaults are an error until gspot.toml sets the value', () => {
    using sandbox = createTemporaryFolder();
    const source = buildSandboxSettings(['sql'], { rules: true });
    const settings = parseSettings(source, sandbox.path);
    expect(validateKeys(conflictingSettings, settings, new Map(), buildAvailableSettings([], 'basic'))).toStrictEqual([
        { keyPath: ['configurations'], message: CONFLICT_MESSAGE },
    ]);
    const corrected = parseSettings(`${source}[sql]\ndialect = "sqlite"\n`, sandbox.path);
    expect(validateKeys(conflictingSettings, corrected, new Map(), buildAvailableSettings([], 'basic'))).toStrictEqual(
        [],
    );
    expect(getSettingValue(conflictingSettings, corrected, 'sql.dialect', '')).toMatchObject({
        value: 'sqlite',
        origin: { kind: 'root', name: 'gspot.toml' },
    });
});

test('the conflict is reported at the scope that selects both configurations', () => {
    using sandbox = createTemporaryFolder();
    const settings = parseSettings(
        buildSandboxSettings([], { rules: true, scopes: [{ path: 'db', configurations: ['sql'] }] }),
        sandbox.path,
    );
    const scopes = new Map([['db', conflictingSettings]]);
    expect(
        validateKeys(buildAvailableSettings([], 'basic'), settings, scopes, buildAvailableSettings([], 'basic')),
    ).toStrictEqual([{ keyPath: ['scope', 0, 'configurations'], message: CONFLICT_MESSAGE }]);
});

test('a scope value settles the scopes below it, and a sibling scope still reports the conflict', () => {
    using sandbox = createTemporaryFolder();
    const settings = parseSettings(
        buildSandboxSettings([], {
            rules: true,
            tables: '\n[[scope]]\npath = "app"\nconfigurations = ["sql"]\nsql.dialect = "sqlite"\n[[scope]]\npath = "app/db"\nconfigurations = ["sql"]\n[[scope]]\npath = "other"\nconfigurations = ["sql"]\n',
        }),
        sandbox.path,
    );
    const scopes = new Map(settings.scopes.keys().map((path) => [path, conflictingSettings]));
    expect(
        validateKeys(buildAvailableSettings([], 'basic'), settings, scopes, buildAvailableSettings([], 'basic')),
    ).toStrictEqual([{ keyPath: ['scope', 2, 'configurations'], message: CONFLICT_MESSAGE }]);
    expect(getSettingValue(conflictingSettings, settings, 'sql.dialect', 'app/db')).toMatchObject({
        value: 'sqlite',
        origin: { kind: 'scope', name: 'app' },
    });
});

test('limits that no check reads are refused', () => {
    const errors = validateSettingsText(
        buildSandboxSettings(['sql', 'bash'], {
            rules: true,
            tables: '[limits.sql]\nmax_function_returns = 4\n[limits.bash]\nmax_cyclomatic_complexity = 8\n',
        }),
    );
    expect(errors).toHaveLength(2);
    expect(errors[0]).toStartWith(
        'gspot.toml:5: limits.bash.max_cyclomatic_complexity: There is no setting called limits.bash.max_cyclomatic_complexity.',
    );
    expect(errors[1]).toStartWith(
        'gspot.toml:3: limits.sql.max_function_returns: There is no setting called limits.sql.max_function_returns.',
    );
});

test('only the root can set a Vale rule', () => {
    const prose = { max_sentence_words: 25, max_list_item_words: 35, max_paragraph_sentences: 5 };
    const settings = { configurations: ['prose'], prose };
    expect(validateSettingsText(stringify(settings))).toStrictEqual([]);
    const misplaced = stringify({ ...settings, scope: [{ path: 'app', prose: { max_sentence_words: 40 } }] });
    expect(validateSettingsText(misplaced)).toStrictEqual([
        expect.stringContaining('scope.0.prose: Write prose at the root.') as string,
    ]);
});

test('empty paths give one error each and a misplaced level is distinct from a misspelling', () => {
    const text = stringify({
        scope: [
            { path: '', level: 'all' },
            { path: '', levelz: 'all' },
        ],
    });
    const messages = validateSettingsText(text);
    expect(messages).toHaveLength(4);
    expect(messages.join('\n')).toContain('scope.0.path: Write a folder path.');
    expect(messages.join('\n')).toContain('scope.1.path: Write a folder path.');
    expect(messages.join('\n')).toContain('scope.0.level: Write level at the root.');
    expect(messages.join('\n')).toContain('scope.1.levelz: There is no setting called levelz.');
});

test.each(['app/dist/extra.html', 'dist/extra.html'])('warn about the old build prefix in %s', (path) => {
    const site = { allowed_unlisted_pages: { value: [path], reason: 'Campaign landing page' } };
    const text = stringify({ configurations: ['site'], scope: [{ path: 'app', site }] });
    expect(validateSettingsText(text)).toStrictEqual([
        expect.stringContaining(`Write extra.html relative to app/dist instead of ${path}.`) as string,
    ]);
});

test.each([
    { configuration: 'licenses', name: 'allowed' },
    { configuration: 'docker', name: 'allowed_registries' },
])('an empty $configuration allowlist disables protection and needs a reason', ({ configuration, name }) => {
    const configurations = [configuration];
    const missing = stringify({ configurations, [configuration]: { [name]: [] } });
    const approved = stringify({
        configurations,
        [configuration]: { [name]: { value: [], reason: 'An external service checks this' } },
    });
    expect(validateSettingsText(missing)).toStrictEqual([
        expect.stringContaining(`${configuration}.${name} needs a reason.`) as string,
    ]);
    expect(validateSettingsText(approved)).toStrictEqual([]);
});

test('an empty dependency registry list refuses every registry and needs no reason', () => {
    expect(
        validateSettingsText(
            buildSandboxSettings(['dependencies'], { tables: '[dependencies]\nallowed_registries = []\n' }),
        ),
    ).toStrictEqual([]);
});
