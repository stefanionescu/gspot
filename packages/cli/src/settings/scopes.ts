import { isInFolder } from '#cli/system/paths.ts';
import { GspotError } from '#cli/system/errors.ts';
import { findCheck } from '#cli/manifests/checks.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { NO_ROOT_SCOPE_MESSAGE } from '#cli/config/settings/file.ts';
import { selectScopePath, compareScopeDepth } from '#cli/repository/scopes.ts';
import { listAlwaysSelected, selectConfigurations } from '#cli/manifests/select.ts';

import type {
    Scope,
    Settings,
    IgnoreRecord,
    UnselectedIgnore,
    WrittenScopeTable,
    RemovedConfiguration,
    SelectedConfigurations,
} from '#cli/types/settings.ts';

function findUnselectedOwner(
    scopes: ReadonlyArray<{ configurations: Configuration[] }>,
    checkId: string,
): string | undefined {
    const owner = findCheck(checkId, undefined)?.configuration?.name;
    if (owner === undefined || isConfigurationSelected(scopes, owner)) return undefined;
    return owner;
}

export function listWrittenScopes(settings: Settings): WrittenScopeTable[] {
    const scopes: WrittenScopeTable[] = [{ table: settings, scopePath: '', keyPath: [] }];
    for (const [scopePath, table] of settings.scopes)
        scopes.push({ table, scopePath, keyPath: ['scope', scopes.length - 1] });
    return scopes;
}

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
            .filter(([ancestor]) => isInFolder(scopePath, ancestor))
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

export function describeMissingScope(settings: Settings, checkId: string, owner: string): string | undefined {
    for (const folder of settings.scopes.keys()) {
        const selected = selectConfigurationsForScope(settings, folder);
        if (selected.some((configuration) => configuration.name === owner))
            return `${folder} selects ${owner} for ${checkId}. Restore the missing folder ${folder} or change its scope in gspot.toml.`;
    }
    return undefined;
}

export function describeUnselectedCheck(
    { scopes, settings }: { scopes: readonly Scope[]; settings: Settings },
    checkId: string,
): string | undefined {
    const owner = findUnselectedOwner(scopes, checkId);
    if (owner === undefined) return undefined;
    return (
        describeMissingScope(settings, checkId, owner) ??
        `${checkId} belongs to ${owner}, which no scope selects. Run gspot add ${owner}.`
    );
}

export function assertCheckSelected(session: { scopes: readonly Scope[]; settings: Settings }, checkId: string): void {
    const message = describeUnselectedCheck(session, checkId);
    if (message !== undefined) throw new GspotError('arguments', message);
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
        const configuration = findUnselectedOwner(scopes, check);
        return configuration === undefined ? [] : [{ index, check, configuration }];
    });
}

export function listRemovedConfigurations(settings: Settings): RemovedConfiguration[] {
    return [['', settings] as const, ...settings.scopes].flatMap(([scopePath, table]) =>
        Object.entries(table.removed_configurations).map(([name, reason]) => ({ name, scope: scopePath, reason })),
    );
}

export function getRootScope(scopes: readonly Scope[]): Scope {
    const rootScope = scopes.find((scope) => scope.path === '');
    if (rootScope === undefined) throw new Error(NO_ROOT_SCOPE_MESSAGE);
    return rootScope;
}
