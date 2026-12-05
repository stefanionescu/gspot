import type { Files } from '#cli/types/system.ts';
import { LINK_REFUSAL } from '#cli/config/system.ts';
import type { KeyPath } from '#cli/types/parsers.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { stripTrailingSlashes } from '#cli/system/paths.ts';
import { FIRST_READ } from '#cli/config/settings/validation.ts';
import { listSettingsTables } from '#cli/settings/values/written.ts';
import { listRuleFiles, readConfigurations } from '#cli/manifests/read.ts';
import { scopeSchema, settingsSchema } from '#cli/schemas/settings/file.ts';
import { formatCodeList, formatSimilarNames } from '#cli/system/text/messages.ts';
import { mapSettingPaths, joinScopeSelector, isRuleFileExcluded } from '#cli/settings/values/paths.ts';

import type {
    Settings,
    PathVisitor,
    SettingsError,
    SettingsTable,
    SettingLocation,
    WrittenScopeTable,
} from '#cli/types/settings.ts';

function readPathStats(files: Files, path: string): ReturnType<Files['findStats']> | Error {
    try {
        const stats = files.findStats(path);
        return stats?.isSymbolicLink() === true ? new Error(`${path} ${LINK_REFUSAL}`) : stats;
    } catch (error) {
        if (!(error instanceof Error)) throw error;
        return error;
    }
}

function listPluginRecords(table: SettingsTable, path: KeyPath) {
    return (['eslint', 'stylelint'] as const).flatMap((tool) =>
        (table.tools?.[tool]?.plugins ?? []).map((plugin, index) => ({
            plugin,
            location: [...path, 'tools', tool, 'plugins', index],
        })),
    );
}

function listFilePaths({ table, scopePath }: WrittenScopeTable) {
    const paths: Array<{ value: string; location: SettingLocation }> = [];
    const visit: PathVisitor = (value, location, role) => {
        if (role === 'file') paths.push({ value, location });
        return value;
    };
    const written = Object.entries(table.written).filter(([key]) => key !== 'scope');
    mapSettingPaths(scopePath === '' ? settingsSchema : scopeSchema, Object.fromEntries(written), visit, {
        keys: [],
        names: [],
    });
    return paths;
}

export function validateScopePaths(root: string, settings: Settings): SettingsError[] {
    const paths = settings.scopes
        .values()
        .map((table) => table.written['path'] as string)
        .toArray();
    const files = openFiles(root);
    return paths.flatMap((path, index) => {
        const location: KeyPath = ['scope', index, 'path'];
        const stats = readPathStats(files, stripTrailingSlashes(path));
        if (stats instanceof Error) return [{ path: location, message: stats.message }];
        if (stats === undefined || stats.isDirectory()) return [];
        return [
            {
                path: location,
                message: `The scope ${path} names a file. Name a folder under the repository root.`,
            },
        ];
    });
}

export function validateRuleFilePaths(root: string, settings: Settings): SettingsError[] {
    const files = openFiles(root);
    return listSettingsTables(settings).flatMap((settingsTable) =>
        listFilePaths(settingsTable).flatMap(({ value, location: { keys, names } }) => {
            const path = [...settingsTable.path, ...keys];
            const key = String(names.at(-1));
            const stats = readPathStats(files, joinScopeSelector(value, settingsTable.scopePath));
            if (stats instanceof Error)
                return [
                    {
                        path,
                        message: stats.message,
                    },
                ];
            if (stats?.isFile() === true) return [];
            return [
                {
                    path,
                    message: `${value} names no file. Point ${key} at a file, relative to its table.`,
                },
            ];
        }),
    );
}

/**
Return an error for each plugin record that names a package at another version than the first record of that package.
The tool project installs one version of each package.
*/
export function validatePluginVersions(settings: Settings): SettingsError[] {
    const records = listSettingsTables(settings).flatMap(({ table, path }) =>
        listPluginRecords(table, path).flatMap(({ plugin: { package: name, version }, location }) =>
            name === undefined ? [] : [{ name, version, path: [...location, 'version'] }],
        ),
    );
    const firstVersions = new Map(records.toReversed().map(({ name, version }) => [name, version]));
    return records
        .filter(({ name, version }) => firstVersions.get(name) !== version)
        .map(({ name, path }) => ({
            path,
            message: `The plugin records name ${name} at two versions. Use one version.`,
        }));
}

export function validateRuleExcludes(exclude: string[]): SettingsError[] {
    if (exclude.length === 0) return [];
    const paths = readConfigurations()
        .values()
        .flatMap((configuration) => listRuleFiles(configuration).map((file) => file.path))
        .toArray();
    return exclude.flatMap((excluded, index) => {
        const location: KeyPath = ['rule_files', 'exclude', index];
        const hasFirstRead = FIRST_READ.some((file) => isRuleFileExcluded(file, excluded));
        if (hasFirstRead)
            return [
                {
                    path: location,
                    message: `[rule_files] exclude names ${formatCodeList([excluded])}, which holds a file every agent opens first (${formatCodeList(FIRST_READ)}). Remove the entry.`,
                },
            ];
        const isRuleMatch = paths.some((path) => isRuleFileExcluded(path, excluded));
        if (isRuleMatch) return [];
        const suggestion = formatSimilarNames(
            excluded,
            paths.map((path) => `${GSPOT_PATHS.rules}/${path}`),
        );
        return [
            {
                path: location,
                message: `[rule_files] exclude names ${formatCodeList([excluded])}, which matches no rule.${suggestion}`,
            },
        ];
    });
}
