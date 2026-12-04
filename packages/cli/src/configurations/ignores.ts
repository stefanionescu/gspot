import { listIgnores } from '#cli/settings/tables.ts';
import { GLOB_EXCLUSION } from '#cli/config/system.ts';
import type { ScopeSettings } from '#cli/types/settings.ts';
import { isAnchoredPattern } from '#cli/repository/files/gitignore.ts';
import type { IgnoreSection, PlannedConfig } from '#cli/types/configurations/shared.ts';

export function convertToGlob(pattern: string): string {
    const negative = GLOB_EXCLUSION.test(pattern) ? '!' : '';
    let path = negative === '' ? pattern : pattern.slice(1);
    const isAnchored = path.startsWith('/');
    if (isAnchored) path = path.slice(1);
    const isFolder = path.endsWith('/');
    const bare = isFolder ? path.slice(0, -1) : path;
    const prefix = isAnchored || isAnchoredPattern(path) ? '' : '**/';
    return `${negative}${prefix}${bare}${isFolder ? '/**' : ''}`;
}

export function listCheckIgnoreSections(scopeSettings: ScopeSettings, checkId: string): IgnoreSection[] {
    return listIgnores(scopeSettings, { id: checkId })
        .filter((ignore) => ignore.rule === undefined)
        .map(({ reason, paths }): IgnoreSection => ({ key: 'settings', title: reason, patterns: paths ?? [] }));
}

export function listPlannedIgnoreSections(planned: PlannedConfig, checkId: string): IgnoreSection[] {
    return [...planned.ignoreSections, ...listCheckIgnoreSections(planned.scope.settings, checkId)];
}

/**
Tell whether the paths of an [[ignore]] record put a file back. An extglob such as !(generated)/** puts none back.
*/
export function hasExclusionPath(paths: readonly string[]): boolean {
    return paths.some((path) => GLOB_EXCLUSION.test(path));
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

export function convertToGlobs(sections: IgnoreSection[]): string[] {
    const patterns = sections.flatMap((section) => [
        ...section.patterns.filter((pattern) => !GLOB_EXCLUSION.test(pattern)),
        ...section.patterns.filter((pattern) => GLOB_EXCLUSION.test(pattern)),
    ]);
    return [...new Set(patterns.map((pattern) => convertToGlob(pattern)))];
}

/**
Write the title of an ignore section as comment lines, one for each line of the title.
*/
export function commentSectionTitle(title: string, indent: string): string[] {
    return title
        .replaceAll('\r\n', '\n')
        .replaceAll('\r', '\n')
        .split('\n')
        .map((line) => `${indent}# ${line}`);
}
