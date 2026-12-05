import { isInFolder } from '#cli/system/paths.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import type { DetectedTableBuilder } from '#cli/types/configurations/shared.ts';
import type { TomlTable, DetectedScopes, ScopeConfigurations } from '#cli/types/settings.ts';
import { MESSAGES_FOLDER, MESSAGE_FILE_SUFFIX, TRANSLATIONS_CONFIGURATION } from '#cli/config/settings/detected.ts';

function buildTranslationsTable(selection: ScopeConfigurations, { repository }: DetectedScopes): TomlTable {
    const folder = joinScope(selection.scopePath, MESSAGES_FOLDER);
    const hasMessages = repository.files.some(
        ({ path }) => isInFolder(path, folder) && path.endsWith(MESSAGE_FILE_SUFFIX),
    );
    return hasMessages ? { translations: { messages_folder: folder } } : {};
}

export const TRANSLATIONS_TABLE_BUILDERS: Readonly<Record<string, DetectedTableBuilder>> = {
    [TRANSLATIONS_CONFIGURATION]: buildTranslationsTable,
};
