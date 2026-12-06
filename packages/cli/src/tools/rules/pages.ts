import { RULE_PLACEHOLDER } from '#cli/config/manifests.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { getTool, listDistinctTools } from '#cli/manifests/tools.ts';
import { VALE_TOOL, VALE_BUILTIN_RULE_PREFIX } from '#cli/config/tools/vale.ts';

import {
    BIOME_RULE_PREFIX,
    BIOME_MANIFEST_TOOL,
    ESLINT_MANIFEST_TOOL,
    STYLELINT_SYNTAX_RULE,
    STYLELINT_MANIFEST_TOOL,
} from '#cli/config/tools/rules.ts';

export function findRulePrefix(rule: string): string | undefined {
    const prefixes = listDistinctTools(readConfigurations().values().toArray())
        .map((tool) => tool.rule_prefix)
        .filter((prefix): prefix is string => prefix !== undefined && rule.startsWith(`${prefix}/`));
    prefixes.sort((first, second) => second.length - first.length);
    return prefixes[0];
}

export function isUnlistedRule(tool: string, rule: string): boolean {
    if (tool === VALE_TOOL) return rule.startsWith(VALE_BUILTIN_RULE_PREFIX);
    if (tool === BIOME_MANIFEST_TOOL) return !rule.startsWith(BIOME_RULE_PREFIX);
    if (tool !== ESLINT_MANIFEST_TOOL && tool !== STYLELINT_MANIFEST_TOOL) return false;
    return rule === STYLELINT_SYNTAX_RULE || (rule.includes('/') && findRulePrefix(rule) === undefined);
}

export function findRulePage(tool: string, rule: string): string | undefined {
    const prefix = findRulePrefix(rule);
    if (prefix === undefined) {
        const shippedTool = getTool(readConfigurations().values(), tool);
        return shippedTool.rule_url?.replace(RULE_PLACEHOLDER, () => rule);
    }
    const plugin = listDistinctTools(readConfigurations().values().toArray()).find(
        (tool) => tool.rule_prefix === prefix,
    );
    return plugin?.rule_url?.replace(RULE_PLACEHOLDER, () => rule.slice(prefix.length + 1));
}
