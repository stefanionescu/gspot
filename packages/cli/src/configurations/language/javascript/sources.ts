import { getExtension } from '#cli/system/paths.ts';
import type { Scope } from '#cli/types/settings.ts';
import { EXTENSION_PATTERN } from '#cli/config/manifests.ts';
import { GLOB_SPECIAL_CHARACTERS } from '#cli/config/system.ts';
import { ASTRO_TAG } from '#cli/config/configurations/shared.ts';
import { listTaggedExtensions } from '#cli/repository/files/tags.ts';

import {
    CODE_LANGUAGES,
    MISE_TASKS_GLOB,
    COMPONENT_CONFIGURATIONS,
} from '#cli/config/configurations/javascript/projects.ts';

export function listScriptPatterns(scope: Pick<Scope, 'path' | 'settings'>): string[] {
    const folder = scope.path.replaceAll(GLOB_SPECIAL_CHARACTERS, (match) => `\\${match}`);
    return [
        ...(scope.settings.tables.javascript?.script_files ?? []),
        scope.path === '' ? MISE_TASKS_GLOB : `${folder}/${MISE_TASKS_GLOB}`,
    ];
}

export function listCodePatterns(patterns: string[]): string[] {
    const extensions = listTaggedExtensions(...CODE_LANGUAGES, ...COMPONENT_CONFIGURATIONS, ASTRO_TAG);
    return patterns.filter((pattern) => {
        const extension = getExtension(pattern);
        return extension === '' || !EXTENSION_PATTERN.test(extension) || extensions.includes(extension);
    });
}
