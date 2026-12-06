import { getTable } from '#cli/settings/tables.ts';
import { GLOB_EXCLUSION } from '#cli/config/system.ts';
import { JSON_INDENT } from '#cli/config/tools/programs.ts';
import type { ConfigBuilder, PlannedConfig } from '#cli/types/configurations/shared.ts';
import { convertToGlobs, listCheckIgnoreSections } from '#cli/configurations/ignores.ts';
import { JSCPD_CHECK, JSCPD_IGNORED, JSCPD_IMPORT_PATTERNS } from '#cli/config/configurations/structure.ts';

function buildJscpdFile(planned: PlannedConfig): string {
    const limits = getTable(planned.scope.settings, 'structure');
    const settings = {
        mode: 'strict',
        minLines: limits.min_duplicate_lines,
        minTokens: limits.min_duplicate_tokens,
        absolute: true,
        gitignore: true,
        ignorePattern: JSCPD_IMPORT_PATTERNS,
        ignore: [
            ...JSCPD_IGNORED,
            // jscpd cannot state an exception, so a section of an [[ignore]] record with an exclusion path stays out.
            // jscpd then reads the files of the record, and gspot's matcher drops their findings after the run.
            ...convertToGlobs(
                [...planned.ignoreSections, ...listCheckIgnoreSections(planned.scope.settings, JSCPD_CHECK)].filter(
                    (section) =>
                        section.key !== 'settings' || !section.patterns.some((path) => GLOB_EXCLUSION.test(path)),
                ),
            ).filter((pattern) => !GLOB_EXCLUSION.test(pattern)),
        ],
    };
    return JSON.stringify(settings, null, JSON_INDENT);
}

export const STRUCTURE_CONFIG_BUILDERS: Readonly<Record<string, ConfigBuilder>> = {
    'structure/jscpd.json': buildJscpdFile,
};
