import type { RuleDocs } from './types/plugin.ts';
import { PLUGIN_PREFIX } from './config/plugin.ts';
import type { TSESLint } from '@typescript-eslint/utils';
import { TOPICS, indexRules } from './registry/topics.ts';
import pluginPackage from '../package.json' with { type: 'json' };

const rules = indexRules(Object.values(TOPICS).flat());

const selectLevelRules = (levels: ReadonlyArray<RuleDocs['level']>) =>
    Object.fromEntries(
        Object.entries(rules)
            .filter(([, rule]) => rule.meta.docs !== undefined && levels.includes(rule.meta.docs.level))
            .map(([name]) => [`${PLUGIN_PREFIX}/${name}`, 'error' as const]),
    );

const configPlugins: TSESLint.FlatConfig.Plugins = {};

const plugin = {
    meta: { name: pluginPackage.name, version: pluginPackage.version },
    rules,
    configs: {
        recommended: {
            name: `${PLUGIN_PREFIX}/recommended`,
            plugins: configPlugins,
            rules: selectLevelRules(['recommended']),
        },
        all: {
            name: `${PLUGIN_PREFIX}/all`,
            plugins: configPlugins,
            rules: selectLevelRules(['recommended', 'all']),
        },
    },
};

configPlugins[PLUGIN_PREFIX] = plugin;

export default plugin;
