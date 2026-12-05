import ignore from 'ignore';
import { posix } from 'node:path';
import type { RunCache } from '#cli/types/system.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { isGspotPath } from '#cli/repository/files/ownership.ts';
import type { GitignoreMatcher } from '#cli/types/repository.ts';
import { runGit, buildGitError } from '#cli/repository/git/run.ts';
import { isInside, extractParentFolder } from '#cli/system/paths.ts';
import { joinScope, compareScopeDepth } from '#cli/repository/scopes.ts';
import { isGlobExclusion, stripGlobExclusion } from '#cli/system/patterns.ts';
import { LINE_BREAK, GLOB_EXCLUDE, LEADING_SLASH, TRAILING_SLASH, FOLDER_CONTENTS } from '#cli/config/system.ts';

import {
    GITIGNORE_FILE,
    ANY_FOLDER_PREFIX,
    IGNORE_COMMENT_START,
    IGNORE_NEGATION_START,
    GIT_CHECK_IGNORE_ARGUMENTS,
} from '#cli/config/repository/files.ts';

/**
Anchor a pattern of a .gitignore file at the folder of that file.
*/
function anchorPattern(pattern: string, folder: string): string {
    const body = pattern.replace(LEADING_SLASH, '');
    const isAnchored = isAnchoredPattern(pattern);
    if (folder === '') return isAnchored ? `/${body}` : body;
    return isAnchored ? `/${folder}/${body}` : `/${folder}/**/${body}`;
}

function isIgnored(path: string, ignores: GitignoreMatcher[]): boolean {
    let isPathIgnored = false;
    for (const { base, matcher } of ignores) {
        if (path === base || !path.startsWith(base)) continue;
        const result = matcher.test(path.slice(base.length));
        if (result.ignored) isPathIgnored = true;
        else if (result.unignored) isPathIgnored = false;
    }
    return isPathIgnored;
}

/**
Tell whether an ignore pattern is anchored at the folder of its file. A pattern with a slash before its end is relative
to that folder, and any other pattern matches at any depth below it.
*/
export function isAnchoredPattern(pattern: string): boolean {
    return pattern.slice(0, -1).includes('/');
}

/**
List the patterns of an ignore file, without its blank lines and comments. Git drops the spaces at the end of a line.
*/
export function listIgnoreLines(text: string): string[] {
    return text
        .split(LINE_BREAK)
        .map((line) => line.trimEnd())
        .filter((line) => line !== '' && !line.startsWith(IGNORE_COMMENT_START));
}

/**
Convert an ignore pattern of a file in a folder into a glob from the repository root. The pattern follows the rules of
.gitignore: a slash before its end anchors it at the folder, and a trailing slash matches what a folder holds. A
leading ! stays an exclusion.
*/
export function convertToGlob(pattern: string, folder: string): string {
    const exclusion = isGlobExclusion(pattern) ? GLOB_EXCLUDE : '';
    const path = stripGlobExclusion(pattern);
    const body = path.replace(LEADING_SLASH, '').replace(TRAILING_SLASH, '');
    const contents = TRAILING_SLASH.test(path) ? FOLDER_CONTENTS : '';
    const glob = isAnchoredPattern(path) ? `${body}${contents}` : `${ANY_FOLDER_PREFIX}${body}${contents}`;
    return `${exclusion}${joinScope(folder, glob)}`;
}

/**
Build a test of whether Git ignores a path. A deeper .gitignore overrides the ones above it, so its matcher runs last.
*/
export function buildGitignoreMatcher(cache: RunCache, trackedPaths: string[]): (path: string) => boolean {
    const ignores: GitignoreMatcher[] = trackedPaths
        .filter((path) => posix.basename(path) === GITIGNORE_FILE)
        .map((file) => extractParentFolder(file))
        .toSorted(compareScopeDepth)
        .map((folder) => ({
            base: joinScope(folder, ''),
            matcher: ignore().add(readTrackedText(cache, joinScope(folder, GITIGNORE_FILE))),
        }));
    return (path) => {
        if (!isInside(path)) return false;
        const segments = path.split('/');
        const folders = segments.slice(0, -1).map((_, index) => `${segments.slice(0, index + 1).join('/')}/`);
        return [...folders, path, `${path}/`].some((checkedPath) => isIgnored(checkedPath, ignores));
    };
}

/**
List the patterns of the tracked .gitignore files outside .gspot/, each anchored at the folder of its file. Every clone
tracks the same files, so every clone lists the same patterns. A pattern that matches a tracked file stays out, because
Git checks a tracked file whatever its ignore files say.
*/
export function listGitignorePatterns(cache: RunCache, trackedPaths: string[]): string[] {
    const patterns = [
        ...new Set(
            trackedPaths
                .filter((path) => posix.basename(path) === GITIGNORE_FILE && !isGspotPath(path))
                .flatMap((file) =>
                    listIgnoreLines(readTrackedText(cache, file))
                        .filter((pattern) => !pattern.includes('\\') && !pattern.startsWith(IGNORE_NEGATION_START))
                        .map((pattern) => anchorPattern(pattern, extractParentFolder(file))),
                ),
        ),
    ];
    const everyPattern = ignore().add(patterns);
    const ignoredPaths = trackedPaths.filter((path) => everyPattern.ignores(path));
    return patterns.filter((pattern) => {
        const matcher = ignore().add(pattern);
        return ignoredPaths.every((path) => !matcher.ignores(path));
    });
}

export async function readIgnoredPaths(root: string, paths: string[], cancelSignal?: AbortSignal): Promise<string[]> {
    if (paths.length === 0) return [];
    const result = await runGit(root, GIT_CHECK_IGNORE_ARGUMENTS, {
        stdin: `${paths.join('\0')}\0`,
        cancelSignal,
    });
    if (result.code !== 0 && result.code !== 1) throw buildGitError(GIT_CHECK_IGNORE_ARGUMENTS, result);
    return result.stdout.split('\0').filter((path) => path !== '');
}
