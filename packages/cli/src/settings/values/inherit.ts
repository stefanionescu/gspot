import { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';
import { compareText } from '#cli/system/text/order.ts';
import { stripTrailingSlashes } from '#cli/system/paths.ts';
import { isTable, findValueAt } from '#cli/system/tables.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { commandSchema } from '#cli/schemas/manifests/checks.ts';
import { joinSettingPaths } from '#cli/settings/values/paths.ts';
import { findSchemaAt, unwrapSetting } from '#cli/settings/lookup.ts';
import { NAMING_LANGUAGE_CATEGORIES } from '#cli/config/settings/tables.ts';
import { listWrittenKeys, findWrittenSetting, listApplicableTables } from '#cli/settings/values/written.ts';

import {
    CATEGORY_PARENTS,
    CATEGORY_KEY_SEGMENTS,
    LANGUAGE_GROUP_TABLES,
    SHIPPED_DEFAULT_OWNER,
    SHIPPED_DEFAULT_ORIGIN,
} from '#cli/config/settings/values.ts';
import type {
    Setting,
    Settings,
    SettingMatch,
    SettingOrigin,
    InheritedValue,
    SettingDefault,
    InheritedSetting,
    ReasonRequirement,
    AvailableSettings,
    WrittenScopeTable,
} from '#cli/types/settings.ts';

function findLanguageSetting(
    availableSettings: AvailableSettings,
    table: string,
    language: string,
    name: string,
): SettingMatch | undefined {
    const base = availableSettings.settings.get(`${table}.${name}`);
    const languages = base?.languages ?? [];
    return base && languages.includes(language) ? { setting: base, language } : undefined;
}

function findVariantSetting(
    availableSettings: AvailableSettings,
    table: string,
    language: string,
    rest: string[],
): SettingMatch | undefined {
    const [first, second] = rest;
    if (first === undefined) return undefined;
    if (second === undefined) return findLanguageSetting(availableSettings, table, language, first);
    return table === 'naming' && rest.length === CATEGORY_KEY_SEGMENTS
        ? findCategorySetting(availableSettings, language, first, second)
        : undefined;
}

function findCategorySetting(
    availableSettings: AvailableSettings,
    language: string,
    category: string,
    name: string,
): SettingMatch | undefined {
    const base = availableSettings.settings.get(`naming.${name}`);
    if (!base) return undefined;
    const categories: Readonly<Record<string, readonly string[]>> = NAMING_LANGUAGE_CATEGORIES;
    const isCovered =
        (base.languages ?? []).includes(language) &&
        (categories[language]?.includes(category) === true ||
            (name === 'cases' && availableSettings.defaults.has(`naming.${language}.${category}.cases`)));
    return isCovered ? { setting: base, language, category } : undefined;
}

function isLimitWeakening(direction: ReasonRequirement | undefined, value: unknown, shipped: unknown): boolean {
    if (typeof value !== 'number' || typeof shipped !== 'number') return false;
    if (direction === 'raising') return value > shipped;
    return direction === 'lowering' && value < shipped;
}

function isAddingWeakening(value: unknown, shipped: unknown): boolean {
    if (Array.isArray(value))
        return value.some(
            (element) =>
                !Array.isArray(shipped) ||
                shipped.every((shippedElement) => !isDeepStrictEqual(element, shippedElement)),
        );
    if (!isTable(value)) return !isDeepStrictEqual(value, shipped);
    const entries: Array<[string, unknown]> = Object.entries(value);
    return entries.some(([key, child]) => !isTable(shipped) || !isDeepStrictEqual(child, Reflect.get(shipped, key)));
}

function mergeTable(
    inherited: InheritedValue,
    table: WrittenScopeTable,
    {
        setting,
        key,
        possibleKeys,
        folder,
    }: { setting: Setting; key: string; possibleKeys: string[]; folder: string | undefined },
): InheritedValue {
    let result = inherited;
    const written = possibleKeys
        .map((writtenKey) => ({ writtenKey, found: findWrittenSetting(table.table, writtenKey) }))
        .filter((row): row is typeof row & { found: NonNullable<typeof row.found> } => row.found !== undefined);
    const origin: SettingOrigin =
        table.scopePath === '' ? { kind: 'root', name: SETTINGS_FILE } : { kind: 'scope', name: table.scopePath };
    for (const { writtenKey, found } of written) {
        const value = findValueAt(table.table, writtenKey.split('.'));
        result = {
            value: mergeValue(
                setting,
                ['default', 'configuration'].includes(result.origin.kind) &&
                    (setting.name !== 'test_files' || table.scopePath === '')
                    ? undefined
                    : result.value,
                joinSettingPaths(writtenKey, value, folder ?? table.scopePath),
            ),
            origin,
            reason: found.reason,
            ...(writtenKey !== key && { writtenAs: writtenKey }),
        };
    }
    return result;
}

/**
List the written keys from the general setting to the most specific variant.
*/
function getSettingKeys(availableSettings: AvailableSettings, match: SettingMatch, key: string) {
    const { language, category } = match;
    if (language === undefined) return { keys: [key], hasLanguageLimit: false };
    const field = key.slice(key.lastIndexOf('.') + 1);
    const table = match.setting.name.slice(0, match.setting.name.indexOf('.'));
    const hasLanguageDefault = availableSettings.defaults.has(`${table}.${language}.${field}`);
    const keys = hasLanguageDefault && table !== 'limits' ? [] : [match.setting.name];
    if (category !== undefined) {
        const parent = CATEGORY_PARENTS[category] ?? category;
        keys.push(`naming.${language}.${field}`, `naming.${language}.${parent}.${field}`);
    }
    keys.push(key);
    return { keys, hasLanguageLimit: table === 'limits' && hasLanguageDefault };
}

function isAppendableList(setting: Setting): boolean {
    const schema = findSchemaAt(setting.name.split('.'));
    if (schema === undefined) return false;
    const inner = unwrapSetting(schema);
    return inner !== commandSchema && inner instanceof z.ZodArray && !(inner.element instanceof z.ZodObject);
}

function getBaseline(shipped: SettingDefault | undefined): InheritedValue {
    if (shipped === undefined) return { value: undefined, origin: { kind: 'unset', name: '' }, reason: undefined };
    const origin: SettingOrigin =
        shipped.configuration === SHIPPED_DEFAULT_ORIGIN
            ? { kind: 'default', name: SHIPPED_DEFAULT_OWNER }
            : { kind: 'configuration', name: shipped.configuration };
    return { value: shipped.value, origin, reason: undefined };
}

export function isWeakening(setting: Setting, value: unknown, shipped: unknown): boolean {
    if (setting.reason_for === 'disabling' && Array.isArray(value)) {
        if (value.length === 0) return true;
        return Array.isArray(shipped) && shipped.length > 0 && isAddingWeakening(value, shipped);
    }
    if (setting.reason_for === 'adding') return isAddingWeakening(value, shipped);
    return isLimitWeakening(setting.reason_for, value, shipped);
}

/**
Merge two values: lists of plain values append without repeats, tables merge their keys, and command arguments, lists
of tables, and single values replace.
*/
export function mergeValue(setting: Setting, inherited: unknown, found: unknown): unknown {
    if (setting.reason_for === 'disabling' && Array.isArray(found) && found.length === 0) return found;
    if (Array.isArray(inherited) && Array.isArray(found) && isAppendableList(setting))
        return [...new Set([inherited, found].flat())];
    return setting.type === 'table'
        ? Object.fromEntries(
              [inherited, found]
                  .filter((value): value is Record<string, unknown> => isTable(value))
                  .flatMap((table) => Object.entries(table)),
          )
        : found;
}

export function findSetting(availableSettings: AvailableSettings, key: string): SettingMatch | undefined {
    const direct = availableSettings.settings.get(key);
    if (direct) return { setting: direct };
    const [table, language, ...rest] = key.split('.');
    return table === undefined || language === undefined || !LANGUAGE_GROUP_TABLES.has(table)
        ? undefined
        : findVariantSetting(availableSettings, table, language, rest);
}

export function getSettingFolder(
    availableSettings: AvailableSettings,
    settings: Settings,
    setting: Setting,
    scopePath: string,
): string {
    if (setting.path_role !== 'build') return scopePath;
    const folder = getSettingValue(availableSettings, settings, 'site.build_folder', scopePath)?.value;
    if (typeof folder !== 'string') throw new TypeError('A build path needs site.build_folder.');
    return stripTrailingSlashes(folder);
}

export function findSettingDefault(
    availableSettings: AvailableSettings,
    settings: Settings,
    match: SettingMatch,
    scopePath: string,
): SettingDefault | undefined {
    const { setting } = match;
    const table = setting.name.slice(0, setting.name.indexOf('.'));
    const field = setting.name.slice(setting.name.lastIndexOf('.') + 1);
    const keys = [setting.name];
    if (match.language !== undefined) {
        keys.unshift(`${table}.${match.language}.${field}`);
        if (match.category !== undefined) keys.unshift(`${table}.${match.language}.${match.category}.${field}`);
    }
    const shipped = keys.map((key) => availableSettings.defaults.get(key)).find((value) => value !== undefined);
    if (shipped === undefined) return undefined;
    const folder =
        setting.name === 'test_files' ? '' : getSettingFolder(availableSettings, settings, setting, scopePath);
    return { ...shipped, value: joinSettingPaths(setting.name, shipped.value, folder) };
}

export function getSettingValue(
    availableSettings: AvailableSettings,
    settings: Settings,
    key: string,
    scopePath: string,
): InheritedSetting | undefined {
    const match = findSetting(availableSettings, key);
    if (!match) return undefined;
    const { setting } = match;
    const shipped = findSettingDefault(availableSettings, settings, match, scopePath);
    const tables = listApplicableTables(settings, scopePath);
    const { keys, hasLanguageLimit } = getSettingKeys(availableSettings, match, key);
    const baseline = getBaseline(shipped);
    // Resolve build paths against each site's own folder, even when it inherits the command.
    const folder =
        setting.path_role === 'build' || setting.name === 'site.build_folder'
            ? getSettingFolder(availableSettings, settings, setting, scopePath)
            : undefined;
    let inherited = baseline;
    for (const table of tables) {
        inherited = mergeTable(inherited, table, {
            setting,
            key,
            possibleKeys: keys,
            folder,
        });
    }
    // A broad limit may tighten a shipped language limit. Loosening it takes an explicit language setting.
    if (
        inherited.writtenAs === setting.name &&
        hasLanguageLimit &&
        isWeakening(setting, inherited.value, baseline.value)
    )
        return { key, setting, ...baseline };
    return { key, setting, ...inherited };
}

export function formatSettingSource({ kind, name }: SettingOrigin, writtenAs?: string): string {
    const written = writtenAs === undefined ? '' : ` (${writtenAs})`;
    if (kind === 'default') return `${SHIPPED_DEFAULT_ORIGIN}${written}`;
    if (kind === 'scope' || kind === 'configuration') return `${kind} ${name}${written}`;
    return `${kind === 'root' ? name : kind}${written}`;
}

export function listInheritedSettings(
    availableSettings: AvailableSettings,
    settings: Settings,
    scopePath: string,
): InheritedSetting[] {
    const keys = [
        ...new Set([
            ...availableSettings.settings.keys(),
            ...availableSettings.defaults.keys(),
            ...listApplicableTables(settings, scopePath).flatMap(({ table }) =>
                listWrittenKeys(table, availableSettings).filter(
                    (key) => findSetting(availableSettings, key) !== undefined,
                ),
            ),
        ]),
    ].toSorted((a, b) => compareText(a, b));
    return keys
        .map((key) => getSettingValue(availableSettings, settings, key, scopePath))
        .filter((row) => row !== undefined);
}
