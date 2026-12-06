import { GspotError } from '#cli/system/errors.ts';
import { findValueAt } from '#cli/system/tables.ts';
import { stripTrailingSlashes } from '#cli/system/paths.ts';
import { findSetting } from '#cli/settings/values/inherit.ts';
import { settingsSchema } from '#cli/schemas/settings/file.ts';
import { buildSettingsText } from '#cli/settings/toml/text.ts';
import { SETTINGS_FILE } from '#cli/config/repository/files.ts';
import { SETTINGS_PREFACE } from '#cli/config/settings/file.ts';
import { findTomlTable } from '#cli/parsers/formats/toml/edit.ts';
import { buildAvailableSettings } from '#cli/settings/available.ts';
import { selectConfigurationsForScope } from '#cli/settings/scopes.ts';
import { buildSettings, safeParseSettings } from '#cli/settings/parse.ts';
import { formatSettingsErrors } from '#cli/settings/validation/messages.ts';
import { removeRecordPaths, removeUnselectedIgnores } from '#cli/settings/ignores.ts';
import { listWrittenKeys, findWrittenSetting } from '#cli/settings/values/written.ts';

import type {
    Setting,
    TomlTable,
    SettingsFile,
    SettingsTable,
    EditedSettings,
    AvailableSettings,
    WrittenScopeTable,
    ParsedSettingValue,
} from '#cli/types/settings.ts';

/**
Find the table that a scope table writes for a setting key, inside its `{ value, reason }` table when it has one.
*/
function findWrittenTable(scopeTable: TomlTable, key: string): object | undefined {
    const value = findWrittenSetting({ written: scopeTable }, key)?.value;
    if (typeof value !== 'object' || value === null || Array.isArray(value) || value instanceof Date) return undefined;
    return value;
}

function setSettingValue(scopeTable: TomlTable, change: ParsedSettingValue, setting: Setting, key: string): void {
    if (change.type === 'list') setKey(scopeTable, key, change.value);
    else if (
        setting.type === 'table' &&
        typeof change.value === 'object' &&
        change.value !== null &&
        !Array.isArray(change.value) &&
        !(change.value instanceof Date)
    )
        setKey(scopeTable, key, { ...findWrittenTable(scopeTable, key), ...change.value });
    else setKey(scopeTable, key, change.value);
}

/**
Delete the tables along a key path that the removal of their last key left empty, from the deepest up.
*/
function deleteEmptyTables(tables: readonly object[], path: readonly string[]): void {
    for (let index = tables.length - 1; index > 0; index -= 1) {
        const [parent, child] = tables.slice(index - 1, index + 1);
        const segment = path[index - 1];
        if (parent === undefined || child === undefined || segment === undefined || Object.keys(child).length > 0)
            break;
        Reflect.deleteProperty(parent, segment);
    }
}

/**
Remove values from the list that a table writes for a setting, and the records that name them, inside its
`{ value, reason }` table when it has one, so the reason stays. A list that ends empty stays for the caller to remove
with its key.

@returns the values that stay, or nothing when the setting holds no list.
*/
function removeWrittenValues(parent: object, name: string, values: string[]): unknown[] | undefined {
    const written = findWrittenSetting({ written: parent }, name);
    if (written === undefined || !Array.isArray(written.value)) return undefined;
    const gone = new Set<unknown>(values);
    const listed = written.value.filter(
        (element: unknown) => !gone.has(typeof element === 'object' ? findValueAt(element, ['name']) : element),
    );
    const kept = removeRecordPaths(listed, values, (recordPath, removed) => recordPath === removed);
    if (kept.length > 0)
        Reflect.set(parent, name, 'reason' in written ? { ...Reflect.get(parent, name), value: kept } : kept);
    return kept;
}

function overlayFieldTable(target: object, key: string, value: object): object {
    const targetValue: unknown = Reflect.get(target, key);
    if (
        typeof targetValue !== 'object' ||
        targetValue === null ||
        Array.isArray(targetValue) ||
        targetValue instanceof Date
    )
        return value;
    return overlayTable(targetValue, value);
}

export function buildEditedSettings(root: string, edit: SettingsFile): EditedSettings {
    const { text, table } = edit;
    const isCrlf = text.includes('\r\n') && !text.replaceAll('\r\n', '').includes('\n');
    const lfText = isCrlf ? text.replaceAll('\r\n', '\n') : text;
    const opening = SETTINGS_PREFACE.exec(lfText)?.[0] ?? '';
    const edited = opening + buildSettingsText(lfText.slice(opening.length), table);
    const next = isCrlf ? edited.replaceAll('\n', '\r\n') : edited;
    const settings = safeParseSettings(next, root);
    if ('errors' in settings)
        throw new GspotError('arguments', formatSettingsErrors(settings.errors, settings.syntax, SETTINGS_FILE));
    return { text: next, settings, changed: next !== text };
}

export function setKey(table: TomlTable, key: string, value: unknown): void {
    const boundary = key.lastIndexOf('.');
    const path = boundary === -1 ? [] : key.slice(0, boundary).split('.');
    const name = key.slice(boundary + 1);
    const parent = findTomlTable(table, { keys: path, create: true });
    if (parent === undefined) throw new GspotError('arguments', `${key} runs through a value that is not a table.`);
    Reflect.set(parent, name, value);
}

export function removeKey(table: TomlTable, key: string): void {
    const boundary = key.lastIndexOf('.');
    const path = boundary === -1 ? [] : key.slice(0, boundary).split('.');
    const name = key.slice(boundary + 1);
    const tables: object[] = [table];
    let walked: object = table;
    for (const segment of path) {
        const next: unknown = Reflect.get(walked, segment);
        if (typeof next !== 'object' || next === null || Array.isArray(next) || next instanceof Date) return;
        tables.push(next);
        walked = next;
    }
    Reflect.deleteProperty(walked, name);
    deleteEmptyTables(tables, path);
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
offer, and the ignores of the checks whose configuration no scope of the session selects. An ignore sits in the root
table, so it stays while any such scope selects its configuration. The session leaves out a scope whose folder is
missing, so the selection of that scope keeps no ignore.
*/
export function removeUnreadSettings(
    table: TomlTable,
    scopePath: string,
    sessionScopePaths: ReadonlySet<string>,
): string {
    const edited = buildSettings(settingsSchema.parse(table), table);
    const removed: string[] = [];
    const affected = [
        { table: edited, scopePath: '', path: [] },
        ...[...edited.scopes].map(
            ([scopePath, table], index) => ({ table, scopePath, path: ['scope', index] }) satisfies WrittenScopeTable,
        ),
    ].filter(
        (written) =>
            scopePath === '' || written.scopePath === scopePath || written.scopePath.startsWith(`${scopePath}/`),
    );
    for (const written of affected) {
        const selected = selectConfigurationsForScope(edited, written.scopePath);
        const available = buildAvailableSettings(selected, edited.level);
        const keys = removeUnknownKeys(addScopeTable(table, written.scopePath), written.table, available);
        removed.push(...keys.map((key) => (written.scopePath === '' ? key : `${key} (scope ${written.scopePath})`)));
    }
    const summary =
        removed.length === 0
            ? ''
            : ` Removed settings ${new Intl.ListFormat('en', { type: 'conjunction' }).format(removed)}.`;
    const ignores = removeUnselectedIgnores(
        table,
        ['', ...edited.scopes.keys()]
            .filter((path) => sessionScopePaths.has(path))
            .map((scopePath) => ({
                scopePath,
                configurations: selectConfigurationsForScope(edited, scopePath),
            })),
    );
    if (ignores.length === 0) return summary;
    const checks = [...new Set(ignores.map(({ check }) => check))];
    const ignoreCount = `${String(ignores.length)} ignore${ignores.length === 1 ? '' : 's'}`;
    const checkNames = new Intl.ListFormat('en', { type: 'conjunction' }).format(checks);
    return `${summary} Removed ${ignoreCount} of ${checkNames}.`;
}

export function removeFromList(table: TomlTable, key: string, values: string[]): void {
    const boundary = key.lastIndexOf('.');
    const path = boundary === -1 ? [] : key.slice(0, boundary).split('.');
    const parent = findValueAt(table, path);
    if (typeof parent !== 'object' || parent === null || Array.isArray(parent) || parent instanceof Date) return;
    const kept = removeWrittenValues(parent, key.slice(boundary + 1), values);
    if (kept?.length === 0) removeKey(table, key);
}

export function addScopeTable(table: TomlTable, scopePath: string): TomlTable {
    if (scopePath === '') return table;
    const scopes = table['scope'];
    const scopeTable = Array.isArray(scopes)
        ? scopes.find((each: unknown): each is TomlTable => {
              const path =
                  typeof each === 'object' && each !== null && !Array.isArray(each) && !(each instanceof Date)
                      ? findValueAt(each, ['path'])
                      : undefined;
              return typeof path === 'string' && stripTrailingSlashes(path) === stripTrailingSlashes(scopePath);
          })
        : undefined;
    if (scopeTable !== undefined) return scopeTable;
    const created = { path: scopePath };
    table['scope'] = [...(Array.isArray(scopes) ? (scopes as unknown[]) : []), created];
    return created;
}

export function overlayTable<Table extends object>(target: Table, source: object): Table {
    const entries: Array<[string, unknown]> = Object.entries(source);
    for (const [key, value] of entries)
        Reflect.set(
            target,
            key,
            typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date)
                ? overlayFieldTable(target, key, value)
                : value,
        );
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
    const value = findWrittenSetting({ written: scopeTable }, options.key)?.value;
    setKey(scopeTable, options.key, { value, reason: options.reason });
}

export function removeTableKeys(scopeTable: TomlTable, key: string, names: string[]): void {
    const table = findWrittenTable(scopeTable, key);
    if (table === undefined) return;
    for (const name of names) Reflect.deleteProperty(table, name);
    if (Object.keys(table).length === 0) removeKey(scopeTable, key);
}
