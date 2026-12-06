import { GspotError } from '#cli/system/errors.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { shipped, listChecksById } from '#cli/manifests/checks.ts';
import { NO_ROOT_SCOPE_MESSAGE } from '#cli/config/settings/file.ts';
import { selectScopePath, compareScopeDepth } from '#cli/repository/scopes.ts';
import { listAlwaysSelected, selectConfigurations } from '#cli/manifests/select.ts';

import type {
    Scope,
    Settings,
    IgnoreRecord,
    UnselectedIgnore,
    RemovedConfiguration,
    SelectedConfigurations,
} from '#cli/types/settings.ts';

export function findParentScope(scopes: Scope[], path: string): Scope | undefined {
    if (path === '') return undefined;
    const slash = path.lastIndexOf('/');
    const parent = selectScopePath(slash === -1 ? '' : path.slice(0, slash), scopes);
    return scopes.find((scope) => scope.path === parent);
}

export function selectConfigurationsForScope(selected: SelectedConfigurations, scopePath: string): Configuration[] {
    const automatic = listAlwaysSelected();
    const choices = new Set<string>([...selected.configurations, ...automatic]);
    const tables = [
        selected,
        ...[...selected.scopes]
            .filter(([ancestor]) => ancestor === '' || scopePath === ancestor || scopePath.startsWith(`${ancestor}/`))
            .toSorted(([left], [right]) => compareScopeDepth(left, right))
            .map(([, scopeTable]) => scopeTable),
    ];
    for (const table of tables) {
        for (const configuration of table.configurations) choices.add(configuration);
        for (const removed of Object.keys(table.removed_configurations)) choices.delete(removed);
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

export function assertCheckSelected(scopes: ReadonlyArray<{ configurations: Configuration[] }>, checkId: string): void {
    shipped.checks ??= listChecksById(readConfigurations().values());
    const checkOwner = shipped.checks.get(checkId)?.configuration.name;
    const owner = checkOwner === undefined || isConfigurationSelected(scopes, checkOwner) ? undefined : checkOwner;
    if (owner !== undefined)
        throw new GspotError(
            'arguments',
            `${checkId} belongs to ${owner}, which no scope selects. Run gspot add ${owner}.`,
        );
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
        shipped.checks ??= listChecksById(readConfigurations().values());
        const owner = shipped.checks.get(check)?.configuration.name;
        const configuration = owner === undefined || isConfigurationSelected(scopes, owner) ? undefined : owner;
        return configuration === undefined ? [] : [{ index, check, configuration }];
    });
}

export function listRemovedConfigurations(settings: Settings): RemovedConfiguration[] {
    return [['', settings] as const, ...settings.scopes].flatMap(([scopePath, table]) =>
        Object.entries(table.removed_configurations).map(([name, reason]) => ({ name, scope: scopePath, reason })),
    );
}

export function getRootScope(scopes: readonly Scope[]): Scope {
    const root = scopes.find((scope) => scope.path === '');
    if (root === undefined) throw new Error(NO_ROOT_SCOPE_MESSAGE);
    return root;
}
