import type { DetectedTableBuilder } from '#cli/types/configurations/shared.ts';
import { findNearestPackageJson } from '#cli/repository/projects/dependencies.ts';
import { OPENNEXT_PACKAGE, OPENNEXT_TYPE_DEFAULTS, CLOUDFLARE_CONFIGURATION } from '#cli/config/settings/detected.ts';

export const CLOUDFLARE_TABLE_BUILDERS: Readonly<Record<string, DetectedTableBuilder>> = {
    [CLOUDFLARE_CONFIGURATION]: (selection, { repository }) => {
        const owner = findNearestPackageJson(repository.dependencyFiles, selection.scopePath);
        const dependencyNames = owner === undefined ? [] : Object.keys(owner.dependencies);
        return dependencyNames.includes(OPENNEXT_PACKAGE) ? { cloudflare: { ...OPENNEXT_TYPE_DEFAULTS } } : {};
    },
};
