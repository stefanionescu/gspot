import { posix } from 'node:path';
import picomatch from 'picomatch';

import {
    GLOB_EXCLUSION,
    TRAILING_SLASH,
    FOLDER_CONTENTS,
    GLOB_SPECIAL_CHARACTERS,
    REGEXP_SYNTAX_CHARACTERS,
} from '#cli/config/system.ts';

const matcherCache = new Map<string, (path: string) => boolean>();

/**
Tell whether a path pattern leaves out the paths it matches. A leading ! marks such an exclusion, except where it opens
an extglob such as !(generated)/**, which selects every path outside that folder.
*/
export function isGlobExclusion(pattern: string): boolean {
    return GLOB_EXCLUSION.test(pattern);
}

/**
Remove the ! of an exclusion. An extglob such as !(generated)/** keeps its !.
*/
export function stripGlobExclusion(pattern: string): string {
    return pattern.replace(GLOB_EXCLUSION, '');
}

export function buildPathMatcher(
    patterns: string[],
    { dot = true }: { dot?: boolean } = {},
): (path: string) => boolean {
    const key = JSON.stringify([dot, patterns]);
    const cached = matcherCache.get(key);
    if (cached) return cached;
    const included = includeFolderContents(patterns);
    const includes = included
        .filter((pattern) => !isGlobExclusion(pattern))
        .map((pattern) => new RegExp(picomatch.makeRe(pattern, { dot }).source, 's'));
    const excludes = included
        .filter((pattern) => isGlobExclusion(pattern))
        .map((pattern) => new RegExp(picomatch.makeRe(stripGlobExclusion(pattern), { dot }).source, 's'));
    const isMatch = (path: string): boolean =>
        includes.some((pattern) => pattern.test(path)) && excludes.every((pattern) => !pattern.test(path));
    matcherCache.set(key, isMatch);
    return isMatch;
}

export function includeFolderContents(patterns: string[]): string[] {
    return patterns.flatMap((pattern) => {
        const bare = stripGlobExclusion(pattern);
        return picomatch.scan(bare).isGlob
            ? [pattern]
            : [pattern, `${pattern.replace(TRAILING_SLASH, '')}${FOLDER_CONTENTS}`];
    });
}

export function buildFilenameMatcher(names: string[]): (path: string) => boolean {
    const literals = new Set(names.filter((name) => !picomatch.scan(name).isGlob));
    const isGlobMatch = buildPathMatcher(names.filter((name) => picomatch.scan(name).isGlob));
    return (path) => {
        const base = posix.basename(path);
        return literals.has(base) || literals.has(path) || isGlobMatch(base) || isGlobMatch(path);
    };
}

export function escapeGlob(path: string): string {
    return path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
}

export function escapeRegExp(text: string): string {
    return text.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
}
