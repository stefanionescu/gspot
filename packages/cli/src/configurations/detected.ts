import { createRunCache } from '#cli/system/cache.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { DETECTED_TABLE_BUILDERS } from '#cli/configurations/registry.ts';
import type { TomlTable, DetectedScopes, ScopeConfigurations } from '#cli/types/settings.ts';

export function buildDetectedTables(
    selections: ScopeConfigurations[],
    detected: DetectedScopes,
): Map<string, TomlTable> {
    const cache = createRunCache(detected.repository.root);
    const builders = Object.entries(DETECTED_TABLE_BUILDERS);
    return new Map(
        selections.map((selection) => [
            selection.scopePath,
            Object.fromEntries(
                builders
                    .filter(([name]) => isConfigurationSelected([selection], name))
                    .flatMap(([, build]) => Object.entries(build(selection, detected, cache))),
            ),
        ]),
    );
}
