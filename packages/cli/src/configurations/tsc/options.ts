import { listIgnoredRules } from '#cli/settings/tables.ts';
import type { Level, Scope } from '#cli/types/settings.ts';
import type { Configuration } from '#cli/types/manifests.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { NESTJS_CONFIGURATION } from '#cli/config/settings/detected.ts';

import {
    COMPILER_OPTIONS,
    DEFAULT_LEVEL_OPTIONS,
    NESTJS_COMPILER_OPTIONS,
    TYPESCRIPT_TSCONFIG_CHECK,
} from '#cli/config/configurations/shared.ts';

export function selectRequiredTsconfigOptions(level: Level, configurations: Configuration[]): Record<string, boolean> {
    const options: Record<string, boolean> = { ...(level === 'all' ? COMPILER_OPTIONS : DEFAULT_LEVEL_OPTIONS) };
    if (isConfigurationSelected([{ configurations }], NESTJS_CONFIGURATION))
        Object.assign(options, NESTJS_COMPILER_OPTIONS);
    return options;
}

export function listEnforcedTsconfigOptions(level: Level, scope: Scope): Record<string, boolean> {
    const ignored = listIgnoredRules(scope, TYPESCRIPT_TSCONFIG_CHECK);
    return Object.fromEntries(
        Object.entries(selectRequiredTsconfigOptions(level, scope.configurations)).filter(
            ([name]) => !ignored.includes(name),
        ),
    );
}
