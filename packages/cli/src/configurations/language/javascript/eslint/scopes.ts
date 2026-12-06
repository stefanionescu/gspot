import { isDeepStrictEqual } from 'node:util';
import type { Scope } from '#cli/types/settings.ts';
import { findParentScope } from '#cli/settings/scopes.ts';
import { GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import type { ScopeOverride } from '#cli/types/configurations/javascript.ts';
import { compareScopeDepth, listNestedScopePaths } from '#cli/repository/scopes.ts';

/**
List a glob for each scope nested in the scope at `scopePath`, so that a block of that scope leaves their files to them.
*/
export function listNestedScopeGlobs(scopes: ReadonlyArray<{ path: string }>, scopePath: string): string[] {
    return listNestedScopePaths(scopes, scopePath).map((path) => {
        const folder = path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
        return `${folder}/**`;
    });
}

/**
Build the blocks of each scope whose value differs from its parent, deepest last, so a nested scope overrides its
parent.
*/
export function buildScopeOverrideBlocks<Value, Block>(
    scopes: Scope[],
    override: ScopeOverride<Value, Block>,
): Block[] {
    const { get, build, base } = override;
    const changes = scopes
        .toSorted((left, right) => compareScopeDepth(left.path, right.path))
        .map((scope) => ({ scope, parent: findParentScope(scopes, scope.path), value: get(scope) }))
        .filter(({ parent, value }) => {
            const inherited = parent ?? base;
            return !isDeepStrictEqual(value, inherited && get(inherited));
        });
    return changes.flatMap(({ scope, parent, value }) =>
        build({
            scope,
            parent,
            value,
            ignores: listNestedScopeGlobs(
                changes.map((change) => change.scope),
                scope.path,
            ),
        }),
    );
}
