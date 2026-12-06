import type { DetectedTableBuilder } from '#cli/types/configurations/shared.ts';
import type { TomlTable, DetectedScopes, ScopeConfigurations } from '#cli/types/settings.ts';
import { MESSAGES_FOLDER, MESSAGE_FILE_SUFFIX, TRANSLATIONS_CONFIGURATION } from '#cli/config/settings/detected.ts';

function buildTranslationsTable(selection: ScopeConfigurations, { repository }: DetectedScopes): TomlTable {
    const folder = selection.scopePath === '' ? MESSAGES_FOLDER : `${selection.scopePath}/${MESSAGES_FOLDER}`;
    const hasMessages = repository.files.some(
        ({ path }) =>
            (folder === '' || path === folder || path.startsWith(`${folder}/`)) && path.endsWith(MESSAGE_FILE_SUFFIX),
    );
    return hasMessages ? { translations: { messages_folder: MESSAGES_FOLDER } } : {};
}

export const TRANSLATIONS_TABLE_BUILDERS: Readonly<Record<string, DetectedTableBuilder>> = {
    [TRANSLATIONS_CONFIGURATION]: buildTranslationsTable,
};
