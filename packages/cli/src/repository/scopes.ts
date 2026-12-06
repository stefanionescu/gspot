import { compareText } from '#cli/system/text/order.ts';
import { findEnclosingFolder } from '#cli/system/paths.ts';
import { EVERY_FILE_GLOBS } from '#cli/config/repository/setup.ts';
import { GLOB_EXCLUSION, FOLDER_CONTENTS, GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';

const scopeFolderSets = new WeakMap<ReadonlyArray<{ path: string }>, ReadonlySet<string>>();

export function compareScopeDepth(left: string, right: string): number {
    const leftDepth = left === '' ? 0 : left.split('/').length;
    const rightDepth = right === '' ? 0 : right.split('/').length;
    return leftDepth - rightDepth || compareText(left, right);
}

/**
Check whether literal include selectors cover a whole project scope.

@param scopePath the project folder, empty for the root.
@returns true only when no exclusion or partial selector leaves scope content active.
*/
export function isScopeCovered(paths: string[], scopePath: string): boolean {
    if (paths.some((path) => GLOB_EXCLUSION.test(path))) return false;
    if (EVERY_FILE_GLOBS.some((pattern) => paths.includes(pattern))) return true;
    if (scopePath === '') return false;
    const segments = scopePath.split('/');
    return segments.some((_, index) => {
        const literal = segments
            .slice(0, index + 1)
            .join('/')
            .replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
        return paths.includes(literal) || paths.includes(`${literal}${FOLDER_CONTENTS}`);
    });
}

/**
List the paths of the scopes nested in the scope at `scopePath`. The root scope, at the empty path, holds every other
scope.
*/
export function listNestedScopePaths(scopes: ReadonlyArray<{ path: string }>, scopePath: string): string[] {
    return scopes
        .map((scope) => scope.path)
        .filter((path) => path !== scopePath && (scopePath === '' || path.startsWith(`${scopePath}/`)));
}

export function selectScopePath(path: string, scopes: ReadonlyArray<{ path: string }>): string {
    let folders = scopeFolderSets.get(scopes);
    if (folders === undefined) {
        folders = new Set(scopes.map((scope) => scope.path));
        scopeFolderSets.set(scopes, folders);
    }
    return findEnclosingFolder(path, folders) ?? '';
}

export function selectScope<Entry extends { path: string }>(path: string, scopes: readonly Entry[]): Entry {
    const owner = selectScopePath(path, scopes);
    const scope = scopes.find((each) => each.path === owner);
    if (scope === undefined) throw new Error(`No scope owns ${path}.`);
    return scope;
}
