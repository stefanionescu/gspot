import { Glob } from 'bun';
import { Linter } from 'eslint';
import { sep } from 'node:path';
import { test, expect } from 'bun:test';
import { fileURLToPath } from 'node:url';
import plugin from '#eslint-plugin/plugin.ts';
import * as parser from '@typescript-eslint/parser';
import { TOPICS, indexRules } from '#eslint-plugin/registry/topics.ts';

import {
    TWO_CALLS_SOURCE,
    CLIENT_KEY_SOURCE,
    SINGLE_CALL_SOURCE,
    UNTYPED_VIEW_SOURCE,
} from '#tests/config/eslint-plugin.ts';

test('every rule file is registered by topic and listed in name order', () => {
    const folder = fileURLToPath(new URL('../../../../packages/eslint-plugin/src/rules/', import.meta.url));
    const files = [...new Glob('*/*.ts').scanSync(folder)].map((path) =>
        (sep === '/' ? path : path.split(sep).join('/')).slice(0, -'.ts'.length),
    );
    expect(files).toContain('web/no-client-environment');
    const registered = Object.entries(TOPICS).flatMap(([topic, rules]) => rules.map(({ name }) => `${topic}/${name}`));
    expect(registered.toSorted()).toStrictEqual(files.toSorted());
    const names = files.map((path) => path.slice(path.indexOf('/') + 1));
    expect(Object.keys(plugin.rules).toSorted()).toStrictEqual(names.toSorted());
    for (const [topic, rules] of Object.entries(TOPICS)) {
        const listed = rules.map(({ name }) => name);
        expect(listed, topic).toStrictEqual(listed.toSorted());
    }
});

test('two plugin topics cannot register the same rule name', () => {
    const rule = { name: 'duplicate' };
    expect(() => indexRules([rule, { ...rule }])).toThrow('Duplicate ESLint rule: duplicate.');
});

test('the recommended preset reports the rules of its level, and the all preset adds the others', () => {
    const linter = new Linter({ configType: 'flat', cwd: '/repo' });
    const options = { filename: '/repo/app/page.js' };
    const recommended: object[] = [plugin.configs.recommended];
    expect(linter.verify(CLIENT_KEY_SOURCE, recommended, options).map(({ ruleId }) => ruleId)).toStrictEqual([
        'gspot/no-client-environment',
    ]);
    const all: object[] = [plugin.configs.all];
    expect(linter.verify(CLIENT_KEY_SOURCE, all, options).map(({ ruleId }) => ruleId)).toStrictEqual([
        'gspot/no-trivial-functions',
        'gspot/no-client-environment',
    ]);
});

test('a config that registers the plugin again lowers the trivial function limit from two statements to one', () => {
    const linter = new Linter({ configType: 'flat', cwd: '/repo' });
    const config: object[] = [
        plugin.configs.all,
        {
            plugins: { gspot: plugin },
            rules: { 'gspot/no-trivial-functions': ['error', { trivialFunctionStatements: 1 }] },
        },
    ];
    const all: object[] = [plugin.configs.all];
    const finding = [{ ruleId: 'gspot/no-trivial-functions', messageId: 'trivial', line: 1 }];
    expect(linter.verify(TWO_CALLS_SOURCE, all)).toMatchObject(finding);
    expect(linter.verify(TWO_CALLS_SOURCE, config)).toStrictEqual([]);
    expect(linter.verify(SINGLE_CALL_SOURCE, config)).toMatchObject(finding);
});

test('without a TypeScript program, syntax rules still report and type-aware rules stay silent', () => {
    const linter = new Linter({ configType: 'flat', cwd: '/repo' });
    const typedRules = Object.entries(plugin.rules).flatMap(([name, rule]) =>
        rule.meta.docs?.requiresTypeChecking === true ? [[`gspot/${name}`, 'error'] as const] : [],
    );
    expect(typedRules.map(([rule]) => rule)).toContain('gspot/no-in-misuse');
    const config: object = {
        files: ['**/*.tsx'],
        languageOptions: { parser },
        plugins: { gspot: plugin },
        rules: { ...Object.fromEntries(typedRules), 'gspot/no-client-environment': 'error' },
    };
    expect(linter.verify(UNTYPED_VIEW_SOURCE, config, { filename: '/repo/src/view.tsx' })).toMatchObject([
        { ruleId: 'gspot/no-client-environment', messageId: 'private', line: 2 },
    ]);
});
