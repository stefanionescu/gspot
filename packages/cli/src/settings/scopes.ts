import { GspotError } from '#cli/system/errors.ts';
import { extractParentFolder } from '#cli/system/paths.ts';
import { readShippedChecks } from '#cli/manifests/checks.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { NO_ROOT_SCOPE_MESSAGE } from '#cli/config/settings/file.ts';
import { isInScope, selectScopePath, compareScopeDepth } from '#cli/repository/scopes.ts';
import { listAlwaysSelected, selectConfigurations, formatUnselectedConfiguration } from '#cli/manifests/select.ts';

import type {
    Scope,
    Settings,
    IgnoreRecord,
    UnselectedIgnore,
    ScopeConfigurations,
    RemovedConfiguration,
    SelectedConfigurations,
} from '#cli/types/settings.ts';

export function findParentScope(scopes: Scope[], path: string): Scope | undefined {
    if (path === '') return undefined;
    const parent = selectScopePath(extractParentFolder(path), scopes);
    return scopes.find((scope) => scope.path === parent);
}

export function selectConfigurationsForScope(selected: SelectedConfigurations, scopePath: string): Configuration[] {
    const automatic = listAlwaysSelected();
    const choices = new Set<string>([...selected.configurations, ...automatic]);
    const tables = [
        selected,
        ...[...selected.scopes]
            .filter(([ancestor]) => isInScope(scopePath, ancestor))
            .toSorted(([left], [right]) => compareScopeDepth(left, right))
            .map(([, scopeTable]) => scopeTable),
    ];
    for (const table of tables) {
        for (const configuration of table.configurations) choices.add(configuration);
        for (const removed of table.removed_configurations) choices.delete(removed);
    }
    return selectConfigurations([...choices]);
}

export function listSelectedConfigurations(
    scopes: ReadonlyArray<{ configurations: Configuration[] }>,
): Configuration[] {
    const seen = new Map<string, Configuration>();
    for (const scope of scopes)
        for (const configuration of scope.configurations)
            if (!seen.has(configuration.name)) seen.set(configuration.name, configuration);
    return seen.values().toArray();
}

export function isConfigurationSelected(
    scopes: ReadonlyArray<{ configurations: Configuration[] }>,
    name: string,
): boolean {
    return scopes.some((scope) => scope.configurations.some((configuration) => configuration.name === name));
}

/**
Name the configuration that ships a check when no scope selects it.
*/
export function findUnselectedConfiguration(
    scopes: ReadonlyArray<{ configurations: Configuration[] }>,
    checkId: string,
): string | undefined {
    const owner = readShippedChecks().get(checkId)?.configuration.name;
    return owner === undefined || isConfigurationSelected(scopes, owner) ? undefined : owner;
}

export function assertCheckSelected(scopes: ReadonlyArray<{ configurations: Configuration[] }>, checkId: string): void {
    const owner = findUnselectedConfiguration(scopes, checkId);
    if (owner !== undefined) throw new GspotError('arguments', formatUnselectedConfiguration(checkId, owner));
}

/**
List the configurations that the root table and each [[scope]] table select. It reads the settings alone, not the scope
folders of the repository, so the list holds what gspot.toml states, also for a [[scope]] whose folder is missing.
*/
export function listWrittenSelections(selected: SelectedConfigurations): ScopeConfigurations[] {
    return ['', ...selected.scopes.keys()].map((scopePath) => ({
        scopePath,
        configurations: selectConfigurationsForScope(selected, scopePath),
    }));
}

/**
List the ignores whose check belongs to a configuration that no scope selects, each with the index of its record.
*/
export function listUnselectedIgnores(
    scopes: ReadonlyArray<{ configurations: Configuration[] }>,
    ignores: readonly IgnoreRecord[],
): UnselectedIgnore[] {
    return ignores.flatMap(({ check }, index) => {
        if (check === undefined) return [];
        const configuration = findUnselectedConfiguration(scopes, check);
        return configuration === undefined ? [] : [{ index, check, configuration }];
    });
}

export function listRemovedConfigurations(settings: Settings): RemovedConfiguration[] {
    return [['', settings] as const, ...settings.scopes].flatMap(([scopePath, table]) => {
        const reasons = table.written['removed_configurations'] as Record<string, string>;
        return table.removed_configurations.map((name) => ({
            name,
            scope: scopePath,
            reason: reasons[name] as string,
        }));
    });
}

export function getRootScope(scopes: readonly Scope[]): Scope {
    const root = scopes.find((scope) => scope.path === '');
    if (root === undefined) throw new Error(NO_ROOT_SCOPE_MESSAGE);
    return root;
}
