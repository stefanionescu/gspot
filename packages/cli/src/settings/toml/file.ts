import { isUtf8 } from 'node:buffer';
import { GspotError } from '#cli/system/errors.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import type { SettingsFile } from '#cli/types/settings.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { NO_SETTINGS_MESSAGE, SETTINGS_ENCODING_MESSAGE } from '#cli/config/settings/file.ts';

/**
Read the bytes, mode, and text of gspot.toml without following a link out of the repository.
*/
export function readSettingsText(root: string): Pick<SettingsFile, 'text' | 'previous'> {
    const fileSystem = openFileSystem(root);
    const previous = fileSystem.read(SETTINGS_FILE);
    if (previous === undefined) throw new GspotError('settings', NO_SETTINGS_MESSAGE);
    const text = isUtf8(previous.bytes) ? previous.bytes.toString('utf8') : undefined;
    if (text === undefined) throw new GspotError('settings', SETTINGS_ENCODING_MESSAGE);
    return { text, previous };
}

export function readSettingsFile(root: string): SettingsFile {
    const { text, previous } = readSettingsText(root);
    const table = parseTomlFile(SETTINGS_FILE, text);
    return { text, table, previous };
}
