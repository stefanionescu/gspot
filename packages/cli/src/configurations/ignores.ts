import { GLOB_EXCLUSION } from '#cli/config/system.ts';
import type { ScopeSettings } from '#cli/types/settings.ts';
import { convertToGlob } from '#cli/repository/files/gitignore.ts';
import type { IgnoreSection } from '#cli/types/configurations/shared.ts';

/**
List the sections of the [[ignore]] records that name the check and no rule. A record that names no check is in the
shared ignore sections already, so it stays out here and each config lists it once.
*/
export function listCheckIgnoreSections(scopeSettings: ScopeSettings, checkId: string): IgnoreSection[] {
    return scopeSettings.ignores
        .filter((ignore) => ignore.check === checkId && ignore.rule === undefined)
        .map(({ reason, paths }): IgnoreSection => ({ key: 'settings', title: reason, patterns: paths ?? [] }));
}

export function keepFirstPatterns(sections: IgnoreSection[]): IgnoreSection[] {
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
List the patterns that ignore files before the negations that put files back, so that a negation can undo any pattern
above it. `isNegation` tells which patterns the reader of the list takes as negations.
*/
export function orderIgnorePatterns(patterns: readonly string[], isNegation: (pattern: string) => boolean): string[] {
    return [
        ...patterns.filter((pattern) => !isNegation(pattern)),
        ...patterns.filter((pattern) => isNegation(pattern)),
    ];
}

export function convertToGlobs(sections: IgnoreSection[]): string[] {
    const patterns = sections.flatMap((section) =>
        orderIgnorePatterns(section.patterns, (pattern) => GLOB_EXCLUSION.test(pattern)),
    );
    return [...new Set(patterns.map((pattern) => convertToGlob(pattern, '')))];
}
