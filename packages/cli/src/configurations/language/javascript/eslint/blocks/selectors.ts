import type { Session } from '#cli/types/tools.ts';
import type { Level, Scope } from '#cli/types/settings.ts';
import { fillSettingGlobs } from '#cli/repository/files/selection.ts';
import { findNearestPackageJson } from '#cli/repository/projects/dependencies.ts';
import type { SelectorBlock, SelectorPaths } from '#cli/types/configurations/javascript.ts';
import { listNestedScopeGlobs } from '#cli/configurations/language/javascript/eslint/scopes.ts';

import {
    BASE_SELECTORS,
    ENVIRONMENT_SELECTOR,
    ALIAS_IMPORT_SELECTORS,
} from '#cli/config/configurations/javascript/blocks.ts';

function listSettingSelectors(scope: Scope, level: Level): SelectorPaths[] {
    const selectors: SelectorPaths[] = [];
    const owners = scope.settings.tables.structure?.environment_readers ?? [];
    if (level === 'all' && owners.length > 0) selectors.push({ ...ENVIRONMENT_SELECTOR, ignores: owners });
    const importExtension = scope.settings.tables.javascript?.import_extension;
    if (importExtension !== undefined)
        selectors.push(ALIAS_IMPORT_SELECTORS[importExtension === 'extensionless' ? 'never' : 'always']);
    return selectors;
}

/**
Resolve the syntax selectors of each project scope: the base selectors at level all, the selectors of its
configurations, and those of its settings. A later ESLint block replaces the options of a rule instead of merging them.
Each scope gets one list, and gspot/restricted-syntax matches the files of each selector itself.
*/
export function buildSelectorBlocks(
    scopes: Scope[],
    level: Level,
    dependencyFiles: Session['repository']['dependencyFiles'],
): SelectorBlock[] {
    return scopes.map((scope) => {
        const packageJson = findNearestPackageJson(dependencyFiles, scope.path);
        const installed = new Set(packageJson === undefined ? [] : Object.keys(packageJson.dependencies));
        const declarations = scope.configurations
            .flatMap((configuration) => configuration.eslint.selectors)
            .filter(
                (selector) =>
                    (level === 'all' || selector.level === 'basic') &&
                    (selector.dependencies.length === 0 || !installed.isDisjointFrom(new Set(selector.dependencies))),
            );
        const applied = new Map(declarations.map((declaration) => [declaration.selector, declaration]))
            .values()
            .map(({ selector, message, files }): SelectorPaths => ({
                selector,
                message,
                ...(files !== undefined && {
                    files: files.flatMap((glob) => fillSettingGlobs(glob, scope.settings.valuesByKey)),
                }),
            }))
            .filter(({ files }) => files === undefined || files.length > 0)
            .toArray();
        return {
            scopePath: scope.path,
            ignoredScopes: listNestedScopeGlobs(scopes, scope.path),
            selectors: [...(level === 'all' ? BASE_SELECTORS : []), ...applied, ...listSettingSelectors(scope, level)],
        };
    });
}
