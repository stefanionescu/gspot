import { z } from 'zod';
import { findValueAt } from '#cli/system/tables.ts';
import { compareScopeDepth } from '#cli/repository/scopes.ts';
import { findSchemaAt, unwrapSetting } from '#cli/settings/lookup.ts';
import { REMOVED_CONFIGURATIONS } from '#cli/config/settings/validation.ts';

import type {
    Settings,
    SettingsTable,
    WrittenSetting,
    AvailableSettings,
    WrittenScopeTable,
} from '#cli/types/settings.ts';

function isKeyGroup(
    availableSettings: AvailableSettings,
    key: string,
    value: unknown,
): value is Record<string, unknown> {
    if (
        availableSettings.settings.has(key) ||
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        value instanceof Date
    )
        return false;
    const schema = findSchemaAt(key.split('.'));
    return schema !== undefined && unwrapSetting(schema) instanceof z.ZodObject;
}

export function isSettingEmpty(value: unknown): boolean {
    if (typeof value === 'object' && value !== null) return Object.values(value).flat().length === 0;
    const empty: unknown[] = [undefined, false, ''];
    return empty.includes(value);
}

export function listApplicableTables(settings: Settings, scopePath: string): WrittenScopeTable[] {
    return [
        { table: settings, scopePath: '', path: [] },
        ...[...settings.scopes].map(
            ([scopePath, table], index) => ({ table, scopePath, path: ['scope', index] }) satisfies WrittenScopeTable,
        ),
    ]
        .filter(
            (settingsTable) =>
                settingsTable.scopePath === '' ||
                scopePath === settingsTable.scopePath ||
                scopePath.startsWith(`${settingsTable.scopePath}/`),
        )
        .toSorted((left, right) => compareScopeDepth(left.scopePath, right.scopePath));
}

export function findWrittenSetting(settings: { readonly written: object }, key: string): WrittenSetting | undefined {
    const value: unknown = findValueAt(settings.written, key.split('.'));
    if (value === undefined) return undefined;
    if (
        typeof value !== 'object' ||
        value === null ||
        Array.isArray(value) ||
        value instanceof Date ||
        !Object.hasOwn(value, 'value') ||
        !Object.hasOwn(value, 'reason')
    )
        return { value };
    return { value: findValueAt(value, ['value']), reason: findValueAt(value, ['reason']) as string | undefined };
}

export function listWrittenKeys(settings: SettingsTable, availableSettings: AvailableSettings): string[] {
    const keys: string[] = [];
    const pending = Object.entries(settings.written).flatMap(([name, table]) => {
        const fields: Array<[string, unknown]> =
            name !== REMOVED_CONFIGURATIONS &&
            typeof table === 'object' &&
            table !== null &&
            !Array.isArray(table) &&
            !(table instanceof Date)
                ? Object.entries(table)
                : [];
        return availableSettings.settings.has(name)
            ? { key: name, value: table }
            : fields.map(([field, value]) => ({ key: `${name}.${field}`, value }));
    });
    let offset = 0;
    while (offset < pending.length) {
        const { key, value } = pending[offset] as (typeof pending)[number];
        offset++;
        if (isKeyGroup(availableSettings, key, value))
            pending.push(...Object.entries(value).map(([field, child]) => ({ key: `${key}.${field}`, value: child })));
        else keys.push(key);
    }
    const settingKeys = availableSettings.settings
        .keys()
        .filter((key) => findWrittenSetting(settings, key) !== undefined)
        .toArray();
    return [...new Set([...settingKeys, ...keys])];
}
