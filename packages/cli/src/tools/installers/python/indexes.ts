import { resolve } from 'node:path';
import type { PythonIndexSettings } from '#cli/types/tools.ts';
import { PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { listUrlPasswords } from '#cli/tools/installers/credentials.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import { uvSettingsSchema, uvProjectSettingsSchema } from '#cli/schemas/tools.ts';
import { URL_SCHEME, INDEX_SETTINGS, UV_SETTINGS_FILE } from '#cli/config/tools/installers.ts';

export function readPythonIndexSettings(root: string): PythonIndexSettings {
    const uvBytes = readOptionalBytes(root, UV_SETTINGS_FILE, UV_SETTINGS_FILE);
    const uv = uvBytes === undefined ? undefined : decodeCachedText(root, uvBytes, UV_SETTINGS_FILE);
    const projectBytes = readOptionalBytes(root, PYPROJECT_TOML, PYPROJECT_TOML);
    const project = projectBytes === undefined ? undefined : decodeCachedText(root, projectBytes, PYPROJECT_TOML);
    const table =
        uv === undefined
            ? parseTomlFile(PYPROJECT_TOML, project ?? '', uvProjectSettingsSchema).tool.uv
            : parseTomlFile(UV_SETTINGS_FILE, uv, uvSettingsSchema);
    const selected = Object.fromEntries(Object.entries(table).filter(([key]) => INDEX_SETTINGS.has(key)));
    if (table['find-links'] !== undefined)
        selected['find-links'] = table['find-links'].map((value) =>
            URL_SCHEME.test(value) ? value : resolve(root, value),
        );
    const indexes = (table.index ?? []).map((index) => ({
        ...index,
        url: URL_SCHEME.test(index.url) ? index.url : resolve(root, index.url),
    }));
    if (table.index !== undefined) selected['index'] = indexes;
    const credentials = Object.entries(selected).flatMap(([key, value]) => {
        const values: unknown[] = Array.isArray(value) ? value : [value];
        const settingValues =
            key === 'index'
                ? indexes.map((index) => index.url)
                : values.filter((element) => typeof element === 'string');
        return settingValues.flatMap((value) => listUrlPasswords(value));
    });
    return { settings: selected, credentials };
}
