import type { ImportRule } from '#cli/types/settings.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import type { ImportRuleLookup } from '#cli/types/configurations/structure.ts';
import { listAllowedImportRules } from '#cli/configurations/general/structure/checks/allowed-imports.ts';

export function buildRuleLookup(rules: ImportRule[]): ImportRuleLookup {
    // ESLint matches rule paths without the dot option, so * and ** skip a name that starts with a dot.
    const matchers = rules.map((rule) => buildPathMatcher(rule.paths, { dot: false }));
    return {
        rules,
        findOwner: (path) => {
            const index = matchers.findIndex((matches) => matches(path));
            return index === -1 ? undefined : index;
        },
        allowed: rules.map((_rule, index) => listAllowedImportRules(rules, index)),
    };
}
