import { findValueAt } from '#cli/system/tables.ts';
import { findSchemaAt } from '#cli/settings/lookup.ts';
import { isScopeCovered } from '#cli/repository/scopes.ts';
import { findTomlTable } from '#cli/parsers/formats/toml/edit.ts';
import { rootSettingSchemas } from '#cli/schemas/settings/file.ts';
import type { Check, Configuration } from '#cli/types/manifests.ts';
import { namingCategorySchema } from '#cli/schemas/settings/fields.ts';
import { tableValuesSchema } from '#cli/schemas/settings/configurations.ts';
import { buildPathMatcher, buildIgnoreMatcher } from '#cli/system/patterns.ts';
import { getSettingValue, listInheritedSettings } from '#cli/settings/values/inherit.ts';
import { NAMING_LANGUAGES, NAMING_LANGUAGE_CATEGORIES } from '#cli/config/settings/tables.ts';

import type {
    Scope,
    Settings,
    TableValues,
    ScopeSettings,
    TableSettings,
    InheritedSetting,
    AvailableSettings,
} from '#cli/types/settings.ts';

const NAMING_VARIANT_KEYS: readonly string[] = NAMING_LANGUAGES.flatMap((language) =>
    Object.keys(namingCategorySchema.shape).flatMap((field) => [
        `naming.${language}.${field}`,
        ...NAMING_LANGUAGE_CATEGORIES[language].map((category) => `naming.${language}.${category}.${field}`),
    ]),
);

function listLimitVariantKeys(availableSettings: AvailableSettings): string[] {
    return availableSettings.settings
        .values()
        .filter((setting) => setting.name.startsWith('limits.') && setting.type === 'number')
        .flatMap((setting) =>
            (setting.languages ?? []).map(
                (language) => `limits.${language}.${setting.name.slice(setting.name.lastIndexOf('.') + 1)}`,
            ),
        )
        .toArray();
}

function fillTableValues(tables: Record<string, unknown>, rows: InheritedSetting[]): void {
    const valueRows = rows
        .map((row) => {
            const segments = row.key.split('.');
            const [table, tool] = segments;
            const name = table === 'tools' && tool !== undefined ? `${table}.${tool}` : (table as string);
            const path = segments.slice(name.split('.').length);
            return { row, name, path: path.slice(0, -1), field: path.at(-1) ?? '' };
        })
        .filter(
            ({ row, name }) =>
                Object.hasOwn(tableValuesSchema.shape, name) && findSchemaAt(row.key.split('.')) !== undefined,
        );
    const empty = valueRows.filter(({ row }) => row.value === undefined);
    for (const { row, name } of empty) {
        if (findTomlTable(tables, { keyPath: [name], create: true }) === undefined)
            throw new Error(`The setting ${row.key} runs through a non-table value.`);
    }
    const written = valueRows.filter(({ row }) => row.value !== undefined);
    for (const { row, name, path, field } of written) {
        const table = findTomlTable(tables, { keyPath: [name, ...path], create: true });
        if (table === undefined) throw new Error(`The setting ${row.key} runs through a non-table value.`);
        Reflect.set(table, field, row.reason === undefined ? row.value : { value: row.value, reason: row.reason });
    }
}

export function buildScopeSettings(
    availableSettings: AvailableSettings,
    settings: Settings,
    configurations: Configuration[],
    scopePath: string,
): ScopeSettings {
    const listed = listInheritedSettings(availableSettings, settings, scopePath);
    const listedKeys = new Set(listed.map(({ key }) => key));
    const variants = [...NAMING_VARIANT_KEYS, ...listLimitVariantKeys(availableSettings)]
        .filter((key) => !availableSettings.settings.has(key) && !listedKeys.has(key))
        .map((key) => getSettingValue(availableSettings, settings, key, scopePath))
        .filter((row) => row !== undefined);
    const rows = [...listed, ...variants];
    const valuesByKey = Object.fromEntries(rows.map((row) => [row.key, row.value]));
    const namespaces: Record<string, unknown> = {};
    fillTableValues(namespaces, rows);
    return {
        configurations: configurations.map((configuration) => configuration.name),
        valuesByKey,
        tables: tableValuesSchema.parse(namespaces),
        test_files: rootSettingSchemas.test_files.unwrap().parse(valuesByKey['test_files']),
        ignores: settings.ignore,
    };
}

export function getTable<Name extends keyof TableValues>(
    scopeSettings: ScopeSettings,
    name: Name,
): TableSettings<Name> {
    const value = scopeSettings.tables[name];
    if (value === undefined) throw new Error(`The selected scope has no ${name} settings.`);
    return value;
}

/**
Select the format of the files that one tool config covers, given as globs relative to the scope. An override applies
when its paths match one of those globs joined to the scope path and read as a path, so an override for one folder
leaves the config alone. A later override wins.
*/
export function selectFormat(
    format: TableValues['format'],
    files: readonly string[],
    scopePath: string,
): TableValues['format'] {
    const paths = files.map((glob) => (scopePath === '' ? glob : `${scopePath}/${glob}`));
    let selected = format;
    for (const override of format.override) {
        if (!paths.some(buildPathMatcher(override.paths))) continue;
        selected = {
            ...selected,
            indent_style: override.indent_style ?? selected.indent_style,
            indent_width: override.indent_width ?? selected.indent_width,
            print_width: override.print_width ?? selected.print_width,
            trailing_commas: override.trailing_commas ?? selected.trailing_commas,
            quotes: override.quotes ?? selected.quotes,
        };
    }
    return selected;
}

export function getLimit(scopeSettings: ScopeSettings, key: string, language?: string): number {
    const value =
        findValueAt(scopeSettings.tables.limits, [language ?? '', key]) ??
        findValueAt(scopeSettings.tables.limits, [key]);
    if (typeof value !== 'number')
        throw new TypeError(
            `The selected scope has no ${[language, key].filter((name) => name !== undefined).join('.')} limit.`,
        );
    return value;
}

/**
An ignore without a check name leaves secret scans on. A leaked key stays in Git history even after a file edit.
*/
export function listApplicableIgnores(
    scopeSettings: ScopeSettings,
    check: Pick<Check, 'id' | 'secret_scan'>,
): ScopeSettings['ignores'] {
    return scopeSettings.ignores.filter((ignore) => {
        if (ignore.check === undefined) return check.secret_scan !== true;
        return ignore.check === check.id;
    });
}

/**
Only an ignore without paths reaches a finding on the whole check. Match paths for each ignore separately so a
pattern starting with `!` only puts files back for its own ignore.
*/
export function buildPathIgnores(
    scopeSettings: ScopeSettings,
    check: Pick<Check, 'id' | 'secret_scan'>,
): (path: string) => ScopeSettings['ignores'] {
    const ignores = listApplicableIgnores(scopeSettings, check);
    return (path) =>
        ignores.filter(({ paths }) => paths === undefined || (path !== '' && buildIgnoreMatcher(paths)(path)));
}

export function listIgnoredRules(scope: Scope, checkId: string): string[] {
    return scope.settings.ignores
        .filter((ignore) => ignore.check === checkId)
        .filter((ignore) => ignore.paths === undefined || isScopeCovered(ignore.paths, scope.path))
        .map((ignore) => ignore.rule)
        .filter((rule) => rule !== undefined);
}
