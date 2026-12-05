import type { DetectedTableBuilder } from '#cli/types/configurations/shared.ts';
import { listProjectDependencyNames } from '#cli/repository/projects/dependencies.ts';
import { OPENNEXT_PACKAGE, OPENNEXT_TYPE_DEFAULTS, CLOUDFLARE_CONFIGURATION } from '#cli/config/settings/detected.ts';

export const CLOUDFLARE_TABLE_BUILDERS: Readonly<Record<string, DetectedTableBuilder>> = {
    [CLOUDFLARE_CONFIGURATION]: (selection, { repository }) =>
        listProjectDependencyNames(repository.dependencyFiles, selection.scopePath).includes(OPENNEXT_PACKAGE)
            ? { cloudflare: { ...OPENNEXT_TYPE_DEFAULTS } }
            : {},
};
