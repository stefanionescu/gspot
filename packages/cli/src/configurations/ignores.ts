import { isGlobExclusion } from '#cli/system/patterns.ts';
import type { ScopeSettings } from '#cli/types/settings.ts';
import { convertToGlob } from '#cli/repository/files/gitignore.ts';
import type { IgnoreSection, PlannedConfig } from '#cli/types/configurations/shared.ts';

/**
List the sections of the [[ignore]] records that name the check and no rule. A record that names no check is in the
shared ignore sections already, so it stays out here and each config lists it once.
*/
export function listCheckIgnoreSections(scopeSettings: ScopeSettings, checkId: string): IgnoreSection[] {
    return scopeSettings.ignores
        .filter((ignore) => ignore.check === checkId && ignore.rule === undefined)
        .map(({ reason, paths }): IgnoreSection => ({ key: 'settings', title: reason, patterns: paths ?? [] }));
}

export function listPlannedIgnoreSections(planned: PlannedConfig, checkId: string): IgnoreSection[] {
    return [...planned.ignoreSections, ...listCheckIgnoreSections(planned.scope.settings, checkId)];
}

/**
Tell whether the paths of an [[ignore]] record put a file back. An extglob such as !(generated)/** puts none back.
*/
export function hasExclusionPath(paths: readonly string[]): boolean {
    return paths.some((path) => isGlobExclusion(path));
}

/**
Leave out each section of an [[ignore]] record with an exclusion path, for a config that cannot state such an
exception, such as a Ruff exclude. The tool then reads the files of the record, and gspot's matcher drops its findings
after the run. A section that no record wrote, such as the patterns of .gitignore, stays.
*/
export function removeExclusionIgnores(sections: readonly IgnoreSection[]): IgnoreSection[] {
    return sections.filter((section) => section.key !== 'settings' || !hasExclusionPath(section.patterns));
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
    const patterns = sections.flatMap((section) => orderIgnorePatterns(section.patterns, isGlobExclusion));
    return [...new Set(patterns.map((pattern) => convertToGlob(pattern, '')))];
}

/**
Build the comment lines of the title of an ignore section, one for each line of the title.
*/
export function buildTitleComments(title: string, indent: string): string[] {
    return title
        .replaceAll('\r\n', '\n')
        .replaceAll('\r', '\n')
        .split('\n')
        .map((line) => `${indent}# ${line}`);
}
