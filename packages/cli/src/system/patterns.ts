import { posix } from 'node:path';
import picomatch from 'picomatch';
import { listEnclosingFolders } from '#cli/system/paths.ts';
import { GLOB_EXCLUSION, TRAILING_SLASH, FOLDER_CONTENTS, GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';

const matcherCache = new Map<string, (path: string) => boolean>();

export function buildPathMatcher(
    patterns: string[],
    { dot = true }: { dot?: boolean } = {},
): (path: string) => boolean {
    const key = JSON.stringify([dot, patterns]);
    const cached = matcherCache.get(key);
    if (cached) return cached;
    const included = includeFolderContents(patterns);
    const includes = included
        .filter((pattern) => !GLOB_EXCLUSION.test(pattern))
        .map((pattern) => new RegExp(picomatch.makeRe(pattern, { dot }).source, 's'));
    const excludes = included
        .filter((pattern) => GLOB_EXCLUSION.test(pattern))
        .map((pattern) => new RegExp(picomatch.makeRe(pattern.replace(GLOB_EXCLUSION, ''), { dot }).source, 's'));
    const isMatch = (path: string): boolean =>
        includes.some((pattern) => pattern.test(path)) && excludes.every((pattern) => !pattern.test(path));
    matcherCache.set(key, isMatch);
    return isMatch;
}

/**
Return a function that tells whether the paths of one ignore cover a file. A path covers the file when it matches the
file or a folder above it, so a path that matches a folder covers the files below it. A path that starts with `!` puts
back the files that it covers, also when another path of the ignore matches a folder above them.
*/
export function buildIgnoreMatcher(paths: string[]): (path: string) => boolean {
    const isIncluded = buildPathMatcher(paths.filter((path) => !GLOB_EXCLUSION.test(path)));
    const isExcluded = buildPathMatcher(
        paths.filter((path) => GLOB_EXCLUSION.test(path)).map((path) => path.replace(GLOB_EXCLUSION, '')),
    );
    return (path) => {
        // The last enclosing folder is the root, which no path names.
        const covered = listEnclosingFolders(path).slice(0, -1);
        return covered.some((folder) => isIncluded(folder)) && !covered.some((folder) => isExcluded(folder));
    };
}

export function includeFolderContents(patterns: string[]): string[] {
    return patterns.flatMap((pattern) => {
        const bare = pattern.replace(GLOB_EXCLUSION, '');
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

/**
Escape a literal path or part of a pattern. The caller adds its own glob syntax.
*/
export function escapeGlobLiteral(text: string): string {
    // Picomatch folds a run of backslashes. Character classes keep each one literal.
    const segments = text.split('\\');
    const escaped = segments.map((segment) => segment.replaceAll(GLOB_SPECIAL_CHARACTERS, String.raw`\$&`));
    return escaped.join(String.raw`[\\]`);
}
