import type { ImportRule } from '#cli/types/settings.ts';
import { OWN_FILES_ONLY } from '#cli/config/configurations/structure.ts';

export function listAllowedImportRules(rules: ImportRule[], index: number): string[] {
    const rule = rules[index] as ImportRule;
    return [rule.name, ...(rule.can_import ?? rules.slice(0, index).map(({ name }) => name))];
}

/**
The plugin inserts categories verbatim. In a message template, the caller has already escaped
double braces for ESLint. Preserve that escape when quoting the name.
*/
export function formatImportRuleName(name: string, use: 'category' | 'message' = 'category'): string {
    if (use === 'category') return `rule ${JSON.stringify(name)}`;
    const label = name.replaceAll('"', String.raw`\"`);
    return `"${label}"`;
}

export function formatRefusedImport(allowed: string[], imported: string, owner: string): string {
    const [name = '', ...others] = allowed;
    const names = others.map((rule) => formatImportRuleName(rule, 'message'));
    const reach =
        names.length === 0
            ? OWN_FILES_ONLY
            : new Intl.ListFormat('en', { type: 'conjunction' }).format(['its own files', ...names]);
    const label = formatImportRuleName(name, 'message');
    return `Import rule ${label} may import ${reach}, not ${imported} from ${owner}. Move the code, move that rule above this one, or list the rules it may import in can_import.`;
}
