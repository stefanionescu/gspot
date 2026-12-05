import { remember } from '#cli/system/cache.ts';
import type { Scope } from '#cli/types/settings.ts';
import { buildPathMatcher } from '#cli/system/patterns.ts';
import { CONFIG_BOUND_RUNNERS } from '#cli/config/engine.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import type { Session, SessionBase } from '#cli/types/tools.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { isInFolder, extractParentFolder } from '#cli/system/paths.ts';

const TEST_CONFIG_FOLDERS = Symbol('test config folders');

/**
List the folders that hold a config of a test runner. The plan asks for each check and each nested scope, so a session
lists them once.
*/
function listTestConfigFolders(session: SessionBase, configuration: Configuration): ReadonlySet<string> {
    return remember(session.cache, TEST_CONFIG_FOLDERS, configuration.name, () => {
        const isConfig = buildPathMatcher(configuration.files.paths);
        return new Set(
            session.repository.files.filter(({ path }) => isConfig(path)).map(({ path }) => extractParentFolder(path)),
        );
    });
}

function runsTestsItself(session: Session, scope: Scope, configuration: Configuration): boolean {
    return (
        isConfigurationSelected([scope], configuration.name) &&
        listTestConfigFolders(session, configuration).has(scope.path)
    );
}

/**
Vitest and Jest read the config in their working folder and none above it. So a nested scope with no test config
leaves its tests to an enclosing scope that holds one, and a root with no config leaves them to the nested scopes that
hold one.
*/
export function isRunElsewhere(session: Session, scopePath: string, configuration: Configuration | undefined): boolean {
    if (configuration === undefined || !CONFIG_BOUND_RUNNERS.has(configuration.name)) return false;
    if (listTestConfigFolders(session, configuration).has(scopePath)) return false;
    return session.scopes.some(
        (scope) =>
            scope.path !== scopePath &&
            (scopePath === '' || isInFolder(scopePath, scope.path)) &&
            runsTestsItself(session, scope, configuration),
    );
}

/**
Tell whether a check that runs per scope leaves out the files of a nested scope. Vitest and Jest leave out only a nested
scope that runs its tests itself, because their run covers the tests of every other nested scope.
*/
export function isChildLeftOut(session: Session, scopePath: string, configuration: Configuration | undefined): boolean {
    if (configuration === undefined || !CONFIG_BOUND_RUNNERS.has(configuration.name)) return true;
    const scope = session.scopes.find(({ path }) => path === scopePath);
    return scope !== undefined && runsTestsItself(session, scope, configuration);
}
