import { posix } from 'node:path';
import type { RunCache } from '#cli/types/system.ts';
import { findText } from '#cli/system/files/reads.ts';
import { listOwnFiles } from '#cli/repository/scopes.ts';
import { PBXPROJ_SUFFIX } from '#cli/config/parsers/projects.ts';
import { parseBuildSettings } from '#cli/parsers/projects/xcode/targets.ts';
import type { DetectedTableBuilder } from '#cli/types/configurations/shared.ts';
import { XCODE_DESTINATIONS, SWIFT_CONFIGURATION } from '#cli/config/settings/detected.ts';
import type { TomlTable, DetectedScopes, ScopeConfigurations } from '#cli/types/settings.ts';

function buildSwiftTable(
    selection: ScopeConfigurations,
    { repository, scopes }: DetectedScopes,
    cache: RunCache,
): TomlTable {
    const file = listOwnFiles(repository.files, scopes, selection.scopePath).find(({ path }) =>
        path.endsWith(PBXPROJ_SUFFIX),
    )?.path;
    if (file === undefined) return {};
    const text = findText(repository.root, file);
    const sdkRoot = text === undefined ? undefined : parseBuildSettings(file, text, cache).sdkRoot;
    const destination = XCODE_DESTINATIONS.get(sdkRoot);
    return {
        swift: {
            xcode_project: posix.dirname(file),
            ...(destination !== undefined && { xcode_destination: destination }),
        },
    };
}

export const SWIFT_TABLE_BUILDERS: Readonly<Record<string, DetectedTableBuilder>> = {
    [SWIFT_CONFIGURATION]: buildSwiftTable,
};
