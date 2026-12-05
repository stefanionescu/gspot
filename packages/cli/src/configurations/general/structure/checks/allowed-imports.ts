import type { ImportRule } from '#cli/types/settings.ts';
import { formatNameList } from '#cli/system/text/messages.ts';
import { OWN_FILES_ONLY } from '#cli/config/configurations/structure.ts';

export function listAllowedImportRules(rules: ImportRule[], index: number): string[] {
    const rule = rules[index] as ImportRule;
    return [rule.name, ...(rule.can_import ?? rules.slice(0, index).map(({ name }) => name))];
}

// A rule name prints as the user wrote it. ESLint reads a refusal as a template, and an escape added here breaks the
// one that keeps a brace of the name out of that template.
export function quoteRuleNames(names: readonly string[]): string[] {
    return names.map((name) => `"${name}"`);
}

export function formatRefusedImport(allowed: string[], imported: string, owner: string): string {
    const [name, ...others] = allowed;
    const reach = others.length === 0 ? OWN_FILES_ONLY : formatNameList(['its own files', ...quoteRuleNames(others)]);
    return `Import rule "${String(name)}" may import ${reach}, not ${imported} from ${owner}". Move the code, move that rule above this one, or list the rules it may import in can_import.`;
}
