import { getRequired } from '#cli/system/tables.ts';
import { RECORD_FIELDS } from '#cli/settings/lookup.ts';
import { listWrittenScopes } from '#cli/settings/scopes.ts';
import { joinSettingPaths } from '#cli/settings/values/paths.ts';
import { listConfigurationsOffering } from '#cli/settings/available.ts';
import { formatCodeList, selectSimilarNames } from '#cli/system/text/messages.ts';
import { UNDER_TABLE, AT_TOP_LEVEL, TABLE_KEY_SEGMENTS } from '#cli/config/settings/validation.ts';
import { listWrittenKeys, findWrittenSetting, listApplicableTables } from '#cli/settings/values/written.ts';
import { isWeakening, findSetting, getSettingFolder, findSettingDefault } from '#cli/settings/values/inherit.ts';

import type {
    Setting,
    Settings,
    SettingsError,
    SettingsTable,
    WrittenSetting,
    WrittenKeyLookup,
    AvailableSettings,
} from '#cli/types/settings.ts';

function formatWeakeningError(
    key: string,
    written: WrittenSetting,
    { setting, shipped }: { setting: Setting; shipped: unknown },
): string {
    if (setting.type === 'list') return `${key} needs a reason. Write ${key} = { value = [...], reason = "<why>" }.`;
    const shown = shipped === undefined ? 'default' : `default ${JSON.stringify(shipped)}`;
    const value = JSON.stringify(written.value);
    return `${value} is weaker than the shipped ${shown}, so it needs a reason. Write ${key} = { value = ${value}, reason = "<why>" }.`;
}

function validateWrittenReason(
    key: string,
    written: WrittenSetting,
    weakening: { setting: Setting; folder: string; shipped: unknown },
): SettingsError[] {
    const { setting, folder, shipped } = weakening;
    const joined = joinSettingPaths(key, written.value, folder);
    if (written.reason !== undefined || !isWeakening(setting, joined, shipped)) return [];
    if (setting.type === 'list' && !Array.isArray(written.value)) return [];
    const keyPath = setting.type === 'list' ? [...key.split('.'), 'reason'] : key.split('.');
    return [{ keyPath, message: formatWeakeningError(key, written, weakening) }];
}

function validateWrittenKey(
    key: string,
    table: SettingsTable,
    { availableSettings, settings, scopePath, offered }: WrittenKeyLookup,
): SettingsError[] {
    const match = findSetting(availableSettings, key);
    if (!match)
        return [
            {
                keyPath: key.split('.'),
                message: formatUnknownSetting(key, { available: availableSettings.settings.keys().toArray(), offered }),
            },
        ];
    const written = findWrittenSetting(table, key);
    if (!written) return [];
    const shipped = findSettingDefault(availableSettings, settings, match, scopePath)?.value;
    const folder = getSettingFolder(availableSettings, settings, match.setting, scopePath);
    if (match.setting.path_role === 'build' && Array.isArray(written.value)) {
        const local = scopePath === '' ? folder : folder.slice(scopePath.length + 1);
        const errors = written.value.flatMap((page: unknown, index: number) => {
            if (typeof page !== 'string') return [];
            const prefix = [folder, local].find((path) => page.startsWith(`${path}/`));
            if (prefix === undefined) return [];
            const relative = page.slice(prefix.length + 1);
            return [
                {
                    keyPath: [...key.split('.'), ...(written.reason === undefined ? [] : ['value']), index],
                    message: `Write ${relative} relative to ${folder} instead of ${page}. If the page is under a second ${prefix} folder, write ./${page}.`,
                },
            ];
        });
        if (errors.length > 0) return errors;
    }
    return validateWrittenReason(key, written, { setting: match.setting, folder, shipped });
}

function listUnsettledConflicts(
    availableSettings: AvailableSettings,
    settings: Settings,
    scopeAvailable: Map<string, AvailableSettings>,
): SettingsError[] {
    const errors: SettingsError[] = [];
    const availableByScope = [
        { selected: availableSettings, scopePath: '', keyPath: ['configurations'] },
        ...[...scopeAvailable].map(([scopePath, selected], index) => ({
            selected,
            scopePath,
            keyPath: ['scope', index, 'configurations'],
        })),
    ];
    for (const { selected, scopePath, keyPath } of availableByScope) {
        const tables = listApplicableTables(settings, scopePath);
        for (const { key, message: text } of selected.errors)
            if (tables.every(({ table }) => findWrittenSetting(table, key) === undefined))
                errors.push({ keyPath, message: text });
    }
    return errors;
}

function formatUnknownLimitSetting(key: string, settings: string[]): string {
    const limits = settings.filter((name) => name.startsWith('limits.'));
    const near = selectSimilarNames(key, limits);
    const correction = near.length === 0 ? '' : ` Did you mean ${formatCodeList(near)}?`;
    return correction === ''
        ? `There is no setting called ${key}. The limits that exist are ${formatCodeList(limits.map((name) => name.slice('limits.'.length)))}.`
        : `There is no setting called ${key}.${correction}`;
}

function formatUnknownTable(key: string, availableKeys: string[]): string | undefined {
    if (!key.startsWith('tools.')) return undefined;
    const [parent, table] = key.split('.') as [string, string];
    const tables = new Set(
        availableKeys
            .filter((name) => name.startsWith(`${parent}.`))
            .map((name) => name.split('.', TABLE_KEY_SEGMENTS)[1] as string),
    );
    if (tables.size === 0 || tables.has(table)) return undefined;
    const near = selectSimilarNames(table, [...tables]);
    const correction = near.length === 0 ? '' : ` Did you mean ${formatCodeList(near)}?`;
    return `There is no ${parent}.${table} table.${correction} The ${parent} tables are ${formatCodeList([...tables])}.`;
}

function formatFieldSuggestions(prefix: string, near: string[], keys: string[]): string {
    const rest = keys.filter((each) => !near.includes(each));
    const suggestions = [...near, ...rest];
    const place = prefix === '' ? AT_TOP_LEVEL : UNDER_TABLE;
    const suggestionKeys = prefix === '' ? suggestions : suggestions.map((name) => `${prefix}.${name}`);
    return suggestions.length === 0
        ? `No setting exists ${place}.`
        : `The settings that exist ${place} are ${formatCodeList(suggestionKeys)}.`;
}

function formatUnknownField(key: string, availableKeys: string[]): string {
    const segments = key.split('.');
    const depth = Math.min(key.startsWith('tools.') ? TABLE_KEY_SEGMENTS : 1, segments.length - 1);
    const unknownTable = formatUnknownTable(key, availableKeys);
    if (unknownTable !== undefined) return unknownTable;
    const prefix = segments.slice(0, depth).join('.');
    const keys =
        prefix === ''
            ? [...new Set(availableKeys.map((name) => name.split('.', 1)[0] as string))].filter(
                  (name) => !RECORD_FIELDS.has(name),
              )
            : availableKeys
                  .filter((name) => name.startsWith(`${prefix}.`))
                  .map((name) => name.slice(prefix.length + 1));
    const near = selectSimilarNames(prefix === '' ? key : key.slice(prefix.length + 1), keys);
    const nearKeys = prefix === '' ? near : near.map((name) => `${prefix}.${name}`);
    const correction = near.length === 0 ? '' : ` Did you mean ${formatCodeList(nearKeys)}?`;
    return `There is no setting called ${key}.${correction} ${formatFieldSuggestions(prefix, near, keys)}`;
}

export function formatUnknownSetting(
    key: string,
    { available: availableKeys, offered }: { available: string[]; offered: ReadonlySet<string> },
): string {
    const descendants = availableKeys.filter((name) => name.startsWith(`${key}.`));
    if (descendants.length > 0)
        return `${key} is a table. Name one of its settings, such as ${descendants[0] as string}. The settings are ${formatCodeList(descendants)}.`;
    const table = `${key.split('.', 1)[0] as string}.`;
    const owners = offered.values().some((name) => name.startsWith(table)) ? [] : listConfigurationsOffering(key);
    if (owners.length === 1) {
        const owner = String(owners[0]);
        return `${key} belongs to ${owner}, which no scope selects. Run gspot add ${owner}.`;
    }
    if (owners.length > 1) {
        const ownerList = new Intl.ListFormat('en', { type: 'conjunction' }).format(owners);
        return `${key} belongs to ${ownerList}, and no scope selects any of them. Run gspot add with the one that this repository uses.`;
    }
    return key.startsWith('limits.')
        ? formatUnknownLimitSetting(key, availableKeys)
        : formatUnknownField(key, availableKeys);
}

export function validateKeys(
    availableSettings: AvailableSettings,
    settings: Settings,
    scopeAvailable: Map<string, AvailableSettings>,
    alwaysAccepted: AvailableSettings,
): SettingsError[] {
    const errors = listUnsettledConflicts(availableSettings, settings, scopeAvailable);
    const later = [availableSettings, ...scopeAvailable.values(), alwaysAccepted].toReversed();
    const everywhere: AvailableSettings = {
        settings: new Map(later.flatMap((scopeSettings) => scopeSettings.settings.entries().toArray())),
        defaults: new Map(later.flatMap((scopeSettings) => scopeSettings.defaults.entries().toArray())),
        errors: availableSettings.errors,
    };
    const offered = new Set(everywhere.settings.keys());
    for (const { table, scopePath, keyPath } of listWrittenScopes(settings)) {
        const active = scopePath === '' ? everywhere : getRequired(scopeAvailable, scopePath, 'scope settings');
        const selectedAvailable: AvailableSettings = {
            settings: new Map([...alwaysAccepted.settings, ...active.settings]),
            defaults: new Map([...alwaysAccepted.defaults, ...active.defaults]),
            errors: active.errors,
        };
        const found = listWrittenKeys(table, selectedAvailable).flatMap((key) =>
            validateWrittenKey(key, table, { availableSettings: selectedAvailable, settings, scopePath, offered }),
        );
        errors.push(...found.map((error) => ({ ...error, keyPath: [...keyPath, ...error.keyPath] })));
    }
    return errors;
}
