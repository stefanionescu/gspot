import { GspotError } from '#cli/system/errors.ts';
import { parseJsonFile } from '#cli/parsers/formats/json.ts';
import { parseYamlFile } from '#cli/parsers/formats/yaml.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { JSON_EXTENSION, TOML_EXTENSION, JSONC_EXTENSION, YAML_EXTENSIONS } from '#cli/config/parsers/formats.ts';

/**
Parse a settings file that several tools share, as JSON, JSONC, YAML, or TOML by its extension. Another extension is
a `parse` error.
*/
export function parseSharedFile(text: string, extension: string, path: string): unknown {
    if (extension === JSON_EXTENSION || extension === JSONC_EXTENSION) return parseJsonFile(path, text);
    if (YAML_EXTENSIONS.includes(extension)) return parseYamlFile(path, text);
    if (extension === TOML_EXTENSION) return parseTomlFile(path, text);
    throw new GspotError('parse', `${path}: gspot cannot read the settings format of this shared file.`);
}
