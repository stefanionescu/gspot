import type { Tool } from '#cli/types/manifests.ts';
import { RULE_PLACEHOLDER } from '#cli/config/manifests.ts';
import { listDistinctTools } from '#cli/manifests/tools.ts';
import { getShippedTool, readConfigurations } from '#cli/manifests/read.ts';
import { VALE_TOOL, VALE_BUILTIN_RULE_PREFIX } from '#cli/config/tools/vale.ts';

import {
    BIOME_RULE_PREFIX,
    BIOME_MANIFEST_TOOL,
    ESLINT_MANIFEST_TOOL,
    STYLELINT_SYNTAX_RULE,
    STYLELINT_MANIFEST_TOOL,
} from '#cli/config/tools/rules.ts';

export function extractRulePrefix(rule: string): string | undefined {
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
    return rule === STYLELINT_SYNTAX_RULE || (rule.includes('/') && extractRulePrefix(rule) === undefined);
}

export function findRulePlugin(prefix: string): Tool | undefined {
    return listDistinctTools(readConfigurations().values().toArray()).find((pin) => pin.rule_prefix === prefix);
}

export function findRulePage(tool: string, rule: string): string | undefined {
    const prefix = extractRulePrefix(rule);
    if (prefix === undefined) {
        const pin = getShippedTool(tool);
        return pin.rule_url?.replace(RULE_PLACEHOLDER, () => rule);
    }
    const plugin = findRulePlugin(prefix);
    return plugin?.rule_url?.replace(RULE_PLACEHOLDER, () => rule.slice(prefix.length + 1));
}
