import { posix } from 'node:path';
import { isUtf8 } from 'node:buffer';
import type { RunCache } from '#cli/types/system.ts';
import { selectScopePath } from '#cli/repository/scopes.ts';
import { readOptionalBytes } from '#cli/system/files/reads.ts';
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
    const file = repository.files
        .filter(({ path }) => selectScopePath(path, scopes) === selection.scopePath)
        .find(({ path }) => path.endsWith(PBXPROJ_SUFFIX))?.path;
    if (file === undefined) return {};
    const bytes = readOptionalBytes(repository.root, file, file);
    const text = bytes !== undefined && isUtf8(bytes) ? bytes.toString('utf8') : undefined;
    const sdkRoot = text === undefined ? undefined : parseBuildSettings(file, text, cache).sdkRoot;
    const destination = XCODE_DESTINATIONS.get(sdkRoot);
    return {
        swift: {
            xcode_project: posix.relative(selection.scopePath, posix.dirname(file)),
            ...(destination !== undefined && { xcode_destination: destination }),
        },
    };
}

export const SWIFT_TABLE_BUILDERS: Readonly<Record<string, DetectedTableBuilder>> = {
    [SWIFT_CONFIGURATION]: buildSwiftTable,
};
