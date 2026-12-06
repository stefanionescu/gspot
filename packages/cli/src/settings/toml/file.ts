import { isUtf8 } from 'node:buffer';
import { isDeepStrictEqual } from 'node:util';
import { GspotError } from '#cli/system/errors.ts';
import { openFiles } from '#cli/system/files/open.ts';
import type { SettingsFile } from '#cli/types/settings.ts';
import { OWNER_WRITABLE_FILE } from '#cli/config/system.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import type { Files, FileContents } from '#cli/types/system.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { writePlans, planReplacements } from '#cli/repository/files/writes.ts';
import { NO_SETTINGS_MESSAGE, SETTINGS_ENCODING_MESSAGE } from '#cli/config/settings/file.ts';

/**
Read the bytes, mode, and text of gspot.toml without following a link out of the repository.
*/
export function readSettingsText(root: string): Pick<SettingsFile, 'text' | 'previous'> {
    const files = openFiles(root);
    const previous = files.read(SETTINGS_FILE);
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

export function writeSettings(writer: Files, text: string, previous: FileContents | undefined): void {
    const next = { bytes: Buffer.from(text), mode: previous?.mode ?? OWNER_WRITABLE_FILE };
    if (isDeepStrictEqual(next, previous)) return;
    writePlans(writer, planReplacements(writer, [{ path: SETTINGS_FILE, next, previous }]));
}
