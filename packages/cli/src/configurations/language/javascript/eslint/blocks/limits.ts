import { isDeepStrictEqual } from 'node:util';
import { getRequired } from '#cli/system/tables.ts';
import type { ScopeSettings } from '#cli/types/settings.ts';
import { getLimit, getTable } from '#cli/settings/tables.ts';
import { LIMIT_RULES_BY_CHECK } from '#cli/manifests/limits.ts';
import { ESLINT_CHECK } from '#cli/config/configurations/javascript/eslint.ts';
import { ASTRO_EXTENSION, COMPONENT_EXTENSION } from '#cli/config/parsers/code.ts';
import { JAVASCRIPT_TAG, ASTRO_SCRIPT_FILES } from '#cli/config/configurations/shared.ts';
import { buildScopeOverrideBlocks } from '#cli/configurations/language/javascript/eslint/scopes.ts';
import { COMPONENT_OFF_RULES, ESLINT_LIMIT_OPTIONS } from '#cli/config/configurations/javascript/blocks.ts';

import {
    splitGlobs,
    buildNodePatterns,
    buildExtensionGlob,
} from '#cli/configurations/language/javascript/eslint/files.ts';
import type {
    CodeLanguage,
    EslintRuleBlock,
    PlannedEslintFile,
    EslintLanguageRules,
} from '#cli/types/configurations/javascript.ts';

/**
Get the limit of a scope for one language, from the limits setting that the manifest of javascript/eslint maps to the
rule.
*/
export function getRuleLimit(scopeSettings: ScopeSettings, rule: string, language: CodeLanguage): number {
    const limitRules = getRequired(LIMIT_RULES_BY_CHECK, ESLINT_CHECK, 'limit rules');
    const limit = limitRules[rule];
    if (limit === undefined) throw new Error(`Missing limit setting: ${rule}.`);
    return getLimit(scopeSettings, limit, language);
}

/**
Build the limit rules of a scope for its code files and for its JavaScript files.
*/
export function buildScopeLimitRules(scopeSettings: ScopeSettings): EslintLanguageRules {
    const buildLanguageRules = (language: CodeLanguage): Record<string, unknown> =>
        Object.fromEntries(
            Object.entries(ESLINT_LIMIT_OPTIONS).map(([rule, options]): [string, unknown] => {
                const maximum = getRuleLimit(scopeSettings, rule, language);
                return [rule, ['error', Object.keys(options).length > 0 ? { max: maximum, ...options } : maximum]];
            }),
        );
    return {
        code: {
            ...buildLanguageRules('typescript'),
            'gspot/no-identical-functions': [
                'error',
                { minLines: getTable(scopeSettings, 'structure').min_duplicate_lines },
            ],
        },
        javascript: buildLanguageRules('javascript'),
    };
}

/**
Build a limit block for each scope whose limits differ from its parent, deeper scopes last. The root compares with the
scope that owns the file, whose limits the base blocks hold. A block holds only the rules that change, because ESLint
keeps the earlier blocks' other rules for the same files.

@returns up to two blocks for each scope with its own limits: one for its code files and one for its JavaScript files.
The JavaScript block also restates each rule that the code block changes, because the code block reaches JavaScript
files too. A last block turns max-lines off in the component files, after every block that sets it.
*/
export function buildLimitRuleBlocks(
    planned: Pick<PlannedEslintFile, 'session' | 'scope' | 'nodeFiles' | 'eslintFiles'>,
): EslintRuleBlock[] {
    const { session, nodeFiles } = planned;
    const repositorySettings = session.settings;
    if (repositorySettings.level !== 'all') return [];
    const components = planned.eslintFiles.code.filter((pattern) => COMPONENT_EXTENSION.test(pattern));
    const scopeBlocks = buildScopeOverrideBlocks(session.scopes, {
        base: planned.scope,
        get: ({ settings }) => buildScopeLimitRules(settings),
        build: ({ scope, parent, value }) => {
            const inherited = buildScopeLimitRules((parent ?? planned.scope).settings);
            const javascriptFiles = [buildExtensionGlob(JAVASCRIPT_TAG), ...buildNodePatterns(nodeFiles, scope.path)];
            const code = Object.entries(value.code).filter(
                ([rule, options]) => !isDeepStrictEqual(options, inherited.code[rule]),
            );
            const changed = new Set(code.map(([rule]) => rule));
            const javascript = Object.entries(value.javascript).filter(
                ([rule, options]) => changed.has(rule) || !isDeepStrictEqual(options, inherited.javascript[rule]),
            );
            return [
                { scopePath: scope.path, ...splitGlobs(['**/*']), rules: Object.fromEntries(code) },
                { scopePath: scope.path, ...splitGlobs(javascriptFiles), rules: Object.fromEntries(javascript) },
            ].filter((block) => Object.keys(block.rules).length > 0);
        },
    });
    if (components.length === 0) return scopeBlocks;
    const astroScripts = components.some((pattern) => pattern.endsWith(ASTRO_EXTENSION)) ? ASTRO_SCRIPT_FILES : [];
    const componentFiles = splitGlobs([...components, ...astroScripts]);
    return [...scopeBlocks, { scopePath: '', ...componentFiles, rules: COMPONENT_OFF_RULES }];
}
