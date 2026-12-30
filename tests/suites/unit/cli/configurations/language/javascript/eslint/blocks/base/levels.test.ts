import { testdir } from 'testdirs';
import { test, expect } from 'bun:test';
import plugin from '#eslint-plugin/plugin.ts';
import { LEVELS } from '#cli/config/manifests.ts';
import type { EslintConfiguration } from '#tests/types/setup.ts';
import { buildSandboxSettings } from '#tests/setup/cli/settings.ts';
import { createGitSandbox } from '#tests/setup/sandboxes/repositories.ts';
import { ESLINT_RULE_DUPLICATES } from '#cli/config/configurations/javascript/eslint.ts';
import { prepareEslint, readEslintRules, listLintFindings } from '#tests/setup/eslint/lint.ts';

import {
    ESLINT_RULE_SETTING_CASES,
    DUPLICATE_RULE_OPTIONS_CASE,
} from '#tests/config/configurations/language/javascript/blocks.ts';

test.each([...LEVELS])(
    '%s runs each gspot rule of its level in JavaScript and TypeScript files, except a duplicate of an ESLint rule it runs',
    async (level) => {
        await using sandbox = await testdir({
            'gspot.toml': buildSandboxSettings(['typescript'], { level }),
            'package.json': '{"private":true,"type":"module"}\n',
            'tsconfig.json':
                '{"compilerOptions":{"strict":true,"noEmit":true,"jsx":"preserve"},"include":["view.tsx"]}\n',
            'source.js': '',
            'view.tsx': '',
        });

        const eslint = await prepareEslint(sandbox.path);
        const levels = new Set(level === 'all' ? ['recommended', 'all'] : ['recommended']);
        const duplicates = new Set<string>(level === 'all' ? ESLINT_RULE_SETTING_CASES.map(({ kept }) => kept) : []);
        const expected = Object.fromEntries(
            Object.entries(plugin.rules)
                .filter(([, rule]) => rule.meta.docs?.level !== 'none')
                .map(([name, rule]): [string, number] => [
                    `gspot/${name}`,
                    levels.has(rule.meta.docs?.level ?? 'none') && !duplicates.has(`gspot/${name}`) ? 2 : 0,
                ]),
        );
        const files = ['source.js', 'view.tsx'];
        const tables = await readEslintRules(eslint, files);
        for (const file of files) {
            const table = tables[file]!;
            expect(table['gspot/no-insecure-cookies']?.[0], file).toBe(2);
            expect(
                Object.fromEntries(
                    Object.keys(expected).map((name): [string, number] => [name, table[name]?.[0] ?? 0]),
                ),
                file,
            ).toStrictEqual(expected);
        }
    },
);

test.each([...ESLINT_RULE_SETTING_CASES])(
    'level all keeps $kept on when the settings change its ESLint rule',
    async ({ kept, tables }) => {
        await using sandbox = await testdir({
            'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all', tables }),
            'package.json': '{"private":true,"type":"module"}\n',
            'source.js': '',
        });
        const eslint = await prepareEslint(sandbox.path);
        const { 'source.js': table } = await readEslintRules(eslint, ['source.js']);
        const duplicates = ESLINT_RULE_SETTING_CASES.map(({ kept }) => kept);
        expect(duplicates.map((name) => [name, table?.[name]?.[0] ?? 0])).toStrictEqual(
            duplicates.map((name) => [name, name === kept ? 2 : 0]),
        );
    },
);

test('level all keeps a duplicate gspot rule on when the settings give it options', async () => {
    const { kept, tables } = DUPLICATE_RULE_OPTIONS_CASE;
    await using sandbox = await testdir({
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all', tables }),
        'package.json': '{"private":true,"type":"module"}\n',
        'source.js': '',
    });
    const eslint = await prepareEslint(sandbox.path);
    const { 'source.js': table } = await readEslintRules(eslint, ['source.js']);
    expect(table?.[kept]?.[0]).toBe(2);
});

test('level all keeps every rule that level basic turns on for a React file', async () => {
    const rules: Record<string, EslintConfiguration['rules']> = {};
    for (const level of LEVELS) {
        await using sandbox = await createGitSandbox({
            'gspot.toml': buildSandboxSettings(['react'], { level }),
            'package.json': '{"private":true,"type":"module"}',
            'client.jsx': '',
        });
        const eslint = await prepareEslint(sandbox.path);
        const config = (await eslint.calculateConfigForFile('client.jsx')) as EslintConfiguration;
        rules[level] = config.rules;
    }
    const active = Object.entries(rules['basic']!).filter(([, value]) => Array.isArray(value) && value[0] !== 0);
    expect(active.map(([name]) => name)).toContain('@eslint-react/no-missing-key');
    const eslintRules = new Map<string, string>(
        Object.entries(ESLINT_RULE_DUPLICATES).map(([eslintRule, duplicate]) => [duplicate, eslintRule]),
    );
    for (const [name] of active) {
        const kept = eslintRules.get(name) ?? name;
        expect((rules['all']![kept] as unknown[])[0], kept).not.toBe(0);
    }
});

test('--fix keeps a suppression for a rule that level basic does not run', async () => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'basic' }),
        'package.json': '{"private":true,"type":"module"}',
        'source.js': '',
    });
    const eslint = await prepareEslint(sandbox.path, { fix: true });
    const source =
        '// eslint-disable-next-line max-lines-per-function -- reason: The table reads best in one place.\nexport const value = 1;\n';
    const [fixed] = await eslint.lintText(source, { filePath: 'source.js' });
    expect(fixed?.output).toBeUndefined();
    expect(fixed?.messages).toStrictEqual([]);
});

test.each(LEVELS)('level %s reports the unicorn style rules only at level all', async (level) => {
    await using sandbox = await createGitSandbox({
        'gspot.toml': buildSandboxSettings(['javascript'], { level }),
        'package.json': '{"private":true,"type":"module"}',
        'style.js': ["import { EventEmitter } from 'node:events';", 'export class Bus extends EventEmitter {}'].join(
            '\n',
        ),
    });
    const eslint = await prepareEslint(sandbox.path);
    const rule = 'unicorn/prefer-event-target';
    const findings = await listLintFindings(eslint, sandbox.path, ['style.js'], [rule]);
    expect(findings).toStrictEqual(level === 'all' ? [{ file: 'style.js', rule, line: 2 }] : []);
});

test('an unused disable comment is reported at level all', async () => {
    await using sandbox = await testdir({
        'gspot.toml': buildSandboxSettings(['javascript'], { level: 'all' }),
        'package.json': '{"private":true,"type":"module"}',
        'source.js':
            '// eslint-disable-next-line no-console -- reason: The command prints its result.\nexport const value = 1;\n',
    });
    const eslint = await prepareEslint(sandbox.path);
    expect(await listLintFindings(eslint, sandbox.path, ['source.js'], [])).toStrictEqual([
        { file: 'source.js', rule: null, line: 1 },
    ]);
});
