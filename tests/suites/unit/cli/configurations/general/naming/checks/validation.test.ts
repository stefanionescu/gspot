import { test, expect } from 'bun:test';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { readScopeNamingSettings } from '#tests/setup/cli/naming.ts';
import { validateIdentifier } from '#cli/configurations/general/naming/checks/validation.ts';

import {
    NAME_WORDS,
    NAMING_RULE_CASES,
    NAMING_LIMIT_CASES,
    IDENTIFIER_DEFAULTS,
    NAMING_CONFIGURATIONS,
} from '#tests/config/configurations/general/naming/validation.ts';

test.each([...NAMING_LIMIT_CASES])(
    '$language accepts its exact limits and reports the next character or word',
    async ({ language, category, characters, words }) => {
        const settings = await readScopeNamingSettings(
            buildSandboxSettings(['naming'], {
                rules: true,
                tables: `[naming.${language}]\nmax_characters = ${String(characters)}\nmax_words = ${String(words)}\n`,
            }),
        );
        const separator = ['python', 'bash', 'sql'].includes(language) ? '_' : '';
        const casedWords = NAME_WORDS.map((word, index) =>
            separator === '' && index > 0 ? word.slice(0, 1).toUpperCase() + word.slice(1) : word,
        );
        const names = [
            'z'.repeat(characters),
            'z'.repeat(characters + 1),
            casedWords.slice(0, words).join(separator),
            casedWords.slice(0, words + 1).join(separator),
        ];
        const rules = names.map((name) =>
            validateIdentifier(
                { ...IDENTIFIER_DEFAULTS, file: 'source', language, category, name },
                { settings, isTestFile: false },
            ).map(({ rule }) => rule),
        );
        expect(rules).toStrictEqual([[], ['length'], [], ['words']]);
    },
);

test.each([...NAMING_RULE_CASES])('$name', async ({ tables, identifiers, rules }) => {
    const settings = await readScopeNamingSettings(
        buildSandboxSettings([...NAMING_CONFIGURATIONS], { rules: true, tables }),
    );
    const reported = identifiers.map((fields) =>
        validateIdentifier({ ...IDENTIFIER_DEFAULTS, ...fields }, { settings, isTestFile: false }).map(
            ({ rule }) => rule,
        ),
    );
    expect(reported).toStrictEqual(rules.map((identifierRules) => [...identifierRules]));
});

test('a number word such as base64 counts as one word', async () => {
    const naming = await readScopeNamingSettings(buildSandboxSettings(['naming'], { rules: true }));
    const settings = { ...naming, limitLookup: () => ({ cases: [], maxCharacters: 35, maxWords: 4 }) };
    expect(
        validateIdentifier(
            { ...IDENTIFIER_DEFAULTS, name: 'base64User', category: 'variables', file: 'source.ts' },
            { settings, isTestFile: false },
        ),
    ).toStrictEqual([]);
});

test('a name that breaks all five naming limits gets five findings, and the banned-word message names its word list', async () => {
    const settings = await readScopeNamingSettings(buildSandboxSettings([...NAMING_CONFIGURATIONS], { rules: true }));
    const findings = validateIdentifier(
        { ...IDENTIFIER_DEFAULTS, name: 'helperValue2UserUserWithMoreWordsHere' },
        { settings, isTestFile: false },
    );
    expect(findings.map(({ rule }) => rule)).toStrictEqual([
        'digits',
        'length',
        'words',
        'duplicate-words',
        'banned-word',
    ]);
    expect(findings.at(-1)?.message).toContain('roles list');
});

test('a word of the shipped tests list passes in a test file, and the same word from banned_words is reported there', async () => {
    const shipped = await readScopeNamingSettings(buildSandboxSettings([...NAMING_CONFIGURATIONS], { rules: true }));
    const banned = await readScopeNamingSettings(
        buildSandboxSettings([...NAMING_CONFIGURATIONS], {
            rules: true,
            tables: '[naming]\nbanned_words = ["actual"]\n',
        }),
    );
    const identifier = { ...IDENTIFIER_DEFAULTS, name: 'actualRoot' };
    const namings = [
        { settings: shipped, isTestFile: true },
        { settings: shipped, isTestFile: false },
        { settings: banned, isTestFile: true },
    ];
    expect(namings.map((naming) => validateIdentifier(identifier, naming).map(({ rule }) => rule))).toStrictEqual([
        [],
        ['banned-word'],
        ['banned-word'],
    ]);
});
