import type { ScopeSettings } from '#cli/types/settings.ts';
import { IGNORE_SYNTAXES } from '#cli/config/configurations/shared.ts';
import { IGNORE_NEGATION_START } from '#cli/config/repository/files.ts';
import { GLOB_EXCLUSION, FOLDER_CONTENTS } from '#cli/config/system.ts';
import type { IgnoreSyntax, IgnoreSection } from '#cli/types/configurations/shared.ts';
import { convertToGlob, convertToIgnorePattern } from '#cli/repository/files/gitignore.ts';

function keepFirstPatterns(sections: IgnoreSection[]): IgnoreSection[] {
    const seen = new Set<string>();
    return sections.map((section) => ({
        ...section,
        patterns: section.patterns.filter((pattern) => {
            if (seen.has(pattern)) return false;
            seen.add(pattern);
            return true;
        }),
    }));
}

/**
List the sections of the [[ignore]] records that name the check and no rule. A record that names no check is in the
shared ignore sections already, so it stays out here and each config lists it once.
*/
export function listCheckIgnoreSections(scopeSettings: ScopeSettings, checkId: string): IgnoreSection[] {
    return scopeSettings.ignores
        .filter((ignore) => ignore.check === checkId && ignore.rule === undefined)
        .map(({ reason, paths }): IgnoreSection => ({ key: 'settings', title: reason, patterns: paths ?? [] }));
}

/**
Write the ignore sections in one syntax of IGNORE_SYNTAXES, each pattern once. A section that gspot builds holds
.gitignore patterns, and a section of an [[ignore]] record holds gspot globs. Every list is flat, and an exclusion path
in it puts files back for every other record. So a record with one stays out, its tools read its files, and gspot drops
their findings. A record path that the tools read as a negation stays out too. The negations of a section that gspot
builds come last, or stay out when the tools read no `!`. When the tools read a pattern that matches a folder as that
folder alone, each pattern adds its `/**` form.
*/
export function convertIgnoreSections(sections: IgnoreSection[], syntax: IgnoreSyntax): IgnoreSection[] {
    const { form, negation, coversFolders } = IGNORE_SYNTAXES[syntax];
    const converted = sections.flatMap(({ key, title, patterns }): IgnoreSection[] => {
        if (key === 'settings') {
            if (patterns.some((path) => GLOB_EXCLUSION.test(path))) return [];
            const paths = form === 'glob' ? patterns : patterns.flatMap((path) => convertToIgnorePattern(path) ?? []);
            return [{ key, title, patterns: paths.filter((path) => negation?.test(path) !== true) }];
        }
        const positives = patterns.filter((pattern) => !pattern.startsWith(IGNORE_NEGATION_START));
        const negations = patterns.filter((pattern) => pattern.startsWith(IGNORE_NEGATION_START));
        const ordered = negation === undefined ? positives : [...positives, ...negations];
        return [
            { key, title, patterns: form === 'glob' ? ordered.map((pattern) => convertToGlob(pattern, '')) : ordered },
        ];
    });
    const folded = converted.map((section) => ({
        ...section,
        patterns: section.patterns.flatMap((pattern) =>
            coversFolders || pattern.endsWith(FOLDER_CONTENTS) ? [pattern] : [pattern, `${pattern}${FOLDER_CONTENTS}`],
        ),
    }));
    return keepFirstPatterns(folded);
}
