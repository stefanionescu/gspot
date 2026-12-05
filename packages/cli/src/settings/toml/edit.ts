import { GspotError } from '#cli/system/errors.ts';
import { extractKeyName } from '#cli/settings/lookup.ts';
import { isTable, findValueAt } from '#cli/system/tables.ts';
import { findSetting } from '#cli/settings/values/inherit.ts';
import { buildSettingsText } from '#cli/settings/toml/text.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { SETTINGS_PREFACE } from '#cli/config/settings/file.ts';
import { findTomlTable } from '#cli/parsers/formats/toml/edit.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import { isInFolder, stripTrailingSlashes } from '#cli/system/paths.ts';
import { formatCount, formatNameList } from '#cli/system/text/messages.ts';
import { formatSettingsErrors } from '#cli/settings/validation/messages.ts';
import { safeParseSettings, buildSettingsFromTable } from '#cli/settings/parse.ts';
import { removeRecordPaths, removeUnselectedIgnores } from '#cli/settings/ignores.ts';
import { listWrittenSelections, selectConfigurationsForScope } from '#cli/settings/scopes.ts';
import { isReasonedValue, listWrittenKeys, listSettingsTables } from '#cli/settings/values/written.ts';

import type {
    Setting,
    TomlTable,
    SettingKey,
    SettingsFile,
    SettingsTable,
    EditedSettings,
    AvailableSettings,
    ParsedSettingValue,
} from '#cli/types/settings.ts';

function splitKey(key: string): SettingKey {
    const boundary = key.lastIndexOf('.');
    return { path: boundary === -1 ? [] : key.slice(0, boundary).split('.'), name: extractKeyName(key) };
}

function setSettingValue(scopeTable: TomlTable, change: ParsedSettingValue, setting: Setting, key: string): void {
    if (change.type === 'list') setKey(scopeTable, key, change.value);
    else if (setting.type === 'table' && isTable(change.value)) {
        const written = findValueAt(scopeTable, key.split('.'));
        const writtenValue = isReasonedValue(written) ? written.value : written;
        setKey(scopeTable, key, { ...(isTable(writtenValue) && writtenValue), ...change.value });
    } else setKey(scopeTable, key, change.value);
}

export function buildEditedSettings(root: string, edit: SettingsFile): EditedSettings {
    const { text, table } = edit;
    const opening = SETTINGS_PREFACE.exec(text)?.[0] ?? '';
    const body = text.slice(opening.length);
    const next = opening + buildSettingsText(body, table);
    const settings = safeParseSettings(next, root);
    if ('errors' in settings)
        throw new GspotError('arguments', formatSettingsErrors(settings.errors, settings.syntax, SETTINGS_FILE));
    return { text: next, settings, changed: next !== text };
}

export function setKey(table: TomlTable, key: string, value: unknown): void {
    const { path, name } = splitKey(key);
    const parent = findTomlTable(table, { keys: path, create: true });
    if (parent === undefined) throw new GspotError('arguments', `${key} runs through a value that is not a table.`);
    parent[name] = value;
}

export function removeKey(table: TomlTable, key: string): void {
    const { path, name } = splitKey(key);
    const tables = [table];
    let walked = table;
    for (const segment of path) {
        const next = walked[segment];
        if (!isTable(next)) return;
        tables.push(next);
        walked = next;
    }
    Reflect.deleteProperty(walked, name);
    for (let index = tables.length - 1; index > 0; index -= 1) {
        const [parent, child] = tables.slice(index - 1, index + 1);
        const segment = path[index - 1];
        if (parent === undefined || child === undefined || segment === undefined || Object.keys(child).length > 0)
            break;
        Reflect.deleteProperty(parent, segment);
    }
}

export function removeUnknownKeys(
    table: TomlTable,
    written: SettingsTable,
    availableSettings: AvailableSettings,
): string[] {
    const keys = listWrittenKeys(written, availableSettings).filter(
        (key) => findSetting(availableSettings, key) === undefined,
    );
    for (const key of keys) removeKey(table, key);
    return keys;
}

/**
Delete the settings that no selected configuration reads: the keys that the selection of an edited scope does not
offer, and the ignores of the checks whose configuration no scope selects. An ignore sits in the root table, so it stays
while any scope selects its configuration.
*/
export function removeUnreadSettings(table: TomlTable, scopePath: string): string {
    const edited = buildSettingsFromTable(table);
    const removed: string[] = [];
    const affected = listSettingsTables(edited).filter((written) => isInFolder(written.scopePath, scopePath));
    for (const written of affected) {
        const selected = selectConfigurationsForScope(edited, written.scopePath);
        const available = buildAvailableSettings(selected, edited.level);
        const keys = removeUnknownKeys(addScopeTable(table, written.scopePath), written.table, available);
        removed.push(...keys.map((key) => (written.scopePath === '' ? key : `${key} (scope ${written.scopePath})`)));
    }
    const summary = removed.length === 0 ? '' : ` Removed settings ${formatNameList(removed)}.`;
    const ignores = removeUnselectedIgnores(table, listWrittenSelections(edited));
    if (ignores.length === 0) return summary;
    const checks = [...new Set(ignores.map(({ check }) => check))];
    return `${summary} Removed ${formatCount(ignores.length, 'ignore')} of ${formatNameList(checks)}.`;
}

export function removeFromList(table: TomlTable, key: string, values: string[]): void {
    const { path, name } = splitKey(key);
    const parent = findValueAt(table, path);
    if (!isTable(parent)) return;
    const written = parent[name];
    const value = isReasonedValue(written) ? written.value : written;
    if (!Array.isArray(value)) return;
    const gone = new Set<unknown>(values);
    const listed = value.filter((element: unknown) => !gone.has(isTable(element) ? element['name'] : element));
    const kept = removeRecordPaths(listed, values, (recordPath, removed) => recordPath === removed);
    if (kept.length === 0) removeKey(table, key);
    else parent[name] = isReasonedValue(written) ? { ...written, value: kept } : kept;
}

export function addScopeTable(table: TomlTable, scopePath: string): TomlTable {
    if (scopePath === '') return table;
    const scopes = table['scope'];
    const scopeTable: unknown = Array.isArray(scopes)
        ? scopes.find(
              (each) =>
                  isTable(each) &&
                  typeof each['path'] === 'string' &&
                  stripTrailingSlashes(each['path']) === stripTrailingSlashes(scopePath),
          )
        : undefined;
    if (!isTable(scopeTable)) {
        const created = { path: scopePath };
        table['scope'] = [...(Array.isArray(scopes) ? (scopes as unknown[]) : []), created];
        return created;
    }
    return scopeTable;
}

export function overlayTable(target: TomlTable, source: TomlTable): TomlTable {
    for (const [key, value] of Object.entries(source))
        target[key] = isTable(value) && isTable(target[key]) ? overlayTable(target[key], value) : value;
    return target;
}

export function setSetting(
    scopeTable: TomlTable,
    change: ParsedSettingValue,
    setting: Setting,
    options: { key: string; reason?: string | undefined },
): void {
    setSettingValue(scopeTable, change, setting, options.key);
    if (options.reason === undefined || setting.reason_values === true) return;
    const written = findValueAt(scopeTable, options.key.split('.'));
    const value = isReasonedValue(written) ? written.value : written;
    setKey(scopeTable, options.key, { value, reason: options.reason });
}

export function removeTableKeys(scopeTable: TomlTable, key: string, names: string[]): void {
    const written = findValueAt(scopeTable, key.split('.'));
    const table = isReasonedValue(written) ? written.value : written;
    if (!isTable(table)) return;
    for (const name of names) Reflect.deleteProperty(table, name);
    if (Object.keys(table).length === 0) removeKey(scopeTable, key);
}
