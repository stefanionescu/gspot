import type { z } from 'zod';
import { parse } from '@decimalturn/toml-patch';
import { GspotError } from '#cli/system/errors.ts';
import { findSchemaAt } from '#cli/settings/lookup.ts';
import { stripTrailingSlashes } from '#cli/system/paths.ts';
import { isTable, findValueAt } from '#cli/system/tables.ts';
import { settingsSchema } from '#cli/schemas/settings/file.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { parseTomlFile } from '#cli/parsers/formats/toml/parse.ts';
import { parseTomlSyntax } from '#cli/parsers/formats/toml/syntax.ts';
import { validateSettings } from '#cli/settings/validation/settings.ts';
import { NUMBER_TEXT, TOML_QUOTES, BOOLEAN_WORDS, TOML_COMPOUND_START } from '#cli/config/settings/values.ts';

import {
    formatSettingsIssue,
    formatSettingsErrors,
    formatSettingValueError,
} from '#cli/settings/validation/messages.ts';
import type {
    Setting,
    Settings,
    TomlTable,
    ParsedSettings,
    SettingsFailure,
    ParsedSettingValue,
} from '#cli/types/settings.ts';

function parseInlineValue(text: string): unknown {
    try {
        return (parse(`value = ${text}`) as TomlTable)['value'];
    } catch (error) {
        throw new GspotError(
            'arguments',
            `The value ${text} is not a TOML inline value. Write a list as ["a", "b"] and a table as {key = "value"}, inside single quotes for the shell.`,
            { cause: error },
        );
    }
}

function parseScalarWord(word: string, setting: Setting): unknown {
    if (setting.type === 'boolean' && BOOLEAN_WORDS.has(word)) return word === 'true';
    return setting.type === 'number' && NUMBER_TEXT.test(word) ? Number(word) : word;
}

function parseWords(values: string[], setting: Setting): ParsedSettingValue {
    const [first, ...rest] = values as [string, ...string[]];
    const isCompound = rest.length === 0 && TOML_COMPOUND_START.test(first);
    if (setting.type === 'list') {
        const value = isCompound ? parseInlineValue(first) : values.map((word) => word.replace(TOML_QUOTES, '$2'));
        return { type: 'list', value: value as unknown[] };
    }
    if (rest.length > 0)
        throw new GspotError('arguments', `${setting.name} takes one value. Quote a value with spaces.`);
    return {
        type: 'scalar',
        value: isCompound && setting.type === 'table' ? parseInlineValue(first) : parseScalarWord(first, setting),
    };
}

function removeRefusedPath(written: TomlTable, path: readonly PropertyKey[]): void {
    const parent = findValueAt(
        written,
        path.slice(0, -1).filter((segment) => typeof segment !== 'symbol'),
    );
    const key = path.at(-1);
    if (Array.isArray(parent) && typeof key === 'number') parent.splice(key, 1);
    else if (isTable(parent) && typeof key === 'string') Reflect.deleteProperty(parent, key);
}

/**
Discard an invalid ignore as a unit. Removing only its paths or rule risks exempting the entire project.
Remove each array element once, in reverse order, so earlier indexes stay valid.
*/
function removeRefusedPaths(written: TomlTable, issues: readonly z.core.$ZodIssue[]): void {
    const refused = issues.flatMap((issue) => {
        const [table, index] = issue.path;
        if (table === 'ignore' && typeof index === 'number') return [[table, index]];
        return issue.code === 'unrecognized_keys' ? issue.keys.map((key) => [...issue.path, key]) : [issue.path];
    });
    const distinct = new Map(refused.map((path) => [JSON.stringify(path), path]));
    for (const path of distinct.values().toArray().toReversed()) removeRefusedPath(written, path);
}

export function buildSettings(parsed: ParsedSettings, written: TomlTable): Settings {
    const { command_check: commandChecks, scope: scopes = [], ...document } = parsed;
    const writtenScopes = (written['scope'] ?? []) as TomlTable[];
    return {
        ...document,
        written,
        format: { ...parsed.format },
        tools: { ...parsed.tools },
        ignore: parsed.ignore ?? [],
        commandChecks: Object.fromEntries((commandChecks ?? []).map((check) => [check.id, check] as const)),
        scopes: new Map(
            scopes.map((scope, index) => [
                stripTrailingSlashes(scope.path),
                { ...scope, written: writtenScopes[index] as TomlTable },
            ]),
        ),
    };
}

export function safeParseSettings(
    text: string,
    root: string,
    selecting?: readonly string[],
): Settings | SettingsFailure {
    const written = parseTomlFile(SETTINGS_FILE, text);
    const result = settingsSchema.safeParse(written);
    if (!result.success) {
        const syntax = parseTomlSyntax(text, written);
        const errors = result.error.issues.flatMap((issue) => formatSettingsIssue(issue, syntax));
        const distinct = new Map(errors.map((error) => [JSON.stringify([error.keyPath, error.message]), error]));
        return { errors: distinct.values().toArray(), syntax };
    }
    const settings = buildSettings(result.data, written);
    const errors = validateSettings(settings, root, selecting);
    return errors.length === 0 ? settings : { errors, syntax: parseTomlSyntax(text, written) };
}

/**
Parse the text of gspot.toml and throw on an error. Validation checks that the paths the settings name exist under
`root`.
*/
export function parseSettings(text: string, root: string, selecting?: readonly string[]): Settings {
    const result = safeParseSettings(text, root, selecting);
    if (!('errors' in result)) return result;
    throw new GspotError('settings', formatSettingsErrors(result.errors, result.syntax, SETTINGS_FILE));
}

export function parseSettingValue(values: string[], setting: Setting): ParsedSettingValue {
    const parsed = parseWords(values, setting);
    const schema = findSchemaAt(setting.name.split('.'));
    const validation = schema?.safeParse(parsed.value);
    if (schema === undefined || validation?.success !== false) return parsed;
    throw new GspotError(
        'arguments',
        formatSettingValueError(values.join(' '), setting, { schema, error: validation.error }),
    );
}

/**
Parse the text of gspot.toml without the keys that the schema refuses. A text that the schema still refuses gives the
shipped defaults.
*/
export function parseAcceptedSettings(text: string): Settings {
    const written = parseTomlFile(SETTINGS_FILE, text);
    let parsed = settingsSchema.safeParse(written);
    if (!parsed.success) {
        removeRefusedPaths(written, parsed.error.issues);
        parsed = settingsSchema.safeParse(written);
    }
    if (parsed.success) return buildSettings(parsed.data, written);
    const emptyTable: TomlTable = {};
    return buildSettings(settingsSchema.parse(emptyTable), emptyTable);
}
