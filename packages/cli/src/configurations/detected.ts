import { realpathSync } from 'node:fs';
import type { RunCache } from '#cli/types/system.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { DETECTED_TABLE_BUILDERS } from '#cli/configurations/registry.ts';
import type { TomlTable, DetectedScopes, ScopeConfigurations } from '#cli/types/settings.ts';

export function buildDetectedTables(
    selections: ScopeConfigurations[],
    detected: DetectedScopes,
): Map<string, TomlTable> {
    const cache: RunCache = {
        root: realpathSync(detected.repository.root),
        sources: new Map(),
        texts: new WeakMap(),
        values: new Map(),
    };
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
