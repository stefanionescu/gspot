import { LINK_REFUSAL } from '#cli/config/system.ts';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import type { FileSystem } from '#cli/types/system.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { listWrittenScopes } from '#cli/settings/scopes.ts';
import type { KeyPath } from '#cli/types/parsers/formats.ts';
import { FIRST_READ } from '#cli/config/settings/validation.ts';
import { isInFolder, stripTrailingSlashes } from '#cli/system/paths.ts';
import { listRuleFiles, readConfigurations } from '#cli/manifests/read.ts';
import { formatCodeList, selectSimilarNames } from '#cli/system/text/messages.ts';
import { joinScopeSelector, visitWrittenPaths } from '#cli/settings/values/paths.ts';

import type {
    Settings,
    PathVisitor,
    SettingsError,
    SettingsTable,
    SettingLocation,
    WrittenScopeTable,
} from '#cli/types/settings.ts';

function readPathStats(fileSystem: FileSystem, path: string): ReturnType<FileSystem['readStats']> | Error {
    try {
        const stats = fileSystem.readStats(path);
        return stats?.isSymbolicLink() === true ? new Error(`${path} ${LINK_REFUSAL}`) : stats;
    } catch (error) {
        if (!(error instanceof Error)) throw error;
        return error;
    }
}

function listWrittenPlugins(table: SettingsTable, keyPath: KeyPath) {
    return (['eslint', 'stylelint'] as const).flatMap((tool) =>
        (table.tools?.[tool]?.plugins ?? []).map((plugin, index) => ({
            plugin,
            pluginPath: [...keyPath, 'tools', tool, 'plugins', index],
        })),
    );
}

function listFilePaths(settingsTable: WrittenScopeTable) {
    const paths: Array<{ value: string; location: SettingLocation }> = [];
    const visit: PathVisitor = (value, location, role) => {
        if (role === 'file') paths.push({ value, location });
        return value;
    };
    visitWrittenPaths(settingsTable, visit);
    return paths;
}

export function validateScopePaths(root: string, settings: Settings): SettingsError[] {
    const paths = settings.scopes
        .values()
        .map((table) => table.written['path'] as string)
        .toArray();
    const fileSystem = openFileSystem(root);
    return paths.flatMap((path, index) => {
        const keyPath: KeyPath = ['scope', index, 'path'];
        const stats = readPathStats(fileSystem, stripTrailingSlashes(path));
        if (stats instanceof Error) return [{ keyPath, message: stats.message }];
        if (stats === undefined || stats.isDirectory()) return [];
        return [
            {
                keyPath,
                message: `The scope ${path} names a file. Name a folder under the repository root.`,
            },
        ];
    });
}

export function validateRuleFilePaths(root: string, settings: Settings): SettingsError[] {
    const fileSystem = openFileSystem(root);
    return listWrittenScopes(settings).flatMap((settingsTable) =>
        listFilePaths(settingsTable).flatMap(({ value, location: { keyPath: fieldPath, names } }) => {
            const keyPath = [...settingsTable.keyPath, ...fieldPath];
            const key = String(names.at(-1));
            const stats = readPathStats(fileSystem, joinScopeSelector(value, settingsTable.scopePath, 'file'));
            if (stats instanceof Error)
                return [
                    {
                        keyPath,
                        message: stats.message,
                    },
                ];
            if (stats?.isFile() === true) return [];
            return [
                {
                    keyPath,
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
    const records = listWrittenScopes(settings).flatMap(({ table, keyPath }) =>
        listWrittenPlugins(table, keyPath).flatMap(({ plugin: { package: name, version }, pluginPath }) =>
            name === undefined ? [] : [{ name, version, keyPath: [...pluginPath, 'version'] }],
        ),
    );
    const firstVersions = new Map(records.toReversed().map(({ name, version }) => [name, version]));
    return records
        .filter(({ name, version }) => firstVersions.get(name) !== version)
        .map(({ name, keyPath }) => ({
            keyPath,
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
        const keyPath: KeyPath = ['rule_files', 'exclude', index];
        const hasFirstRead = FIRST_READ.some((file) => {
            const rulePath = `${GSPOT_PATHS.rules}/${file}`;
            const folder = stripTrailingSlashes(excluded);
            return isInFolder(rulePath, folder);
        });
        if (hasFirstRead)
            return [
                {
                    keyPath,
                    message: `[rule_files] exclude names ${formatCodeList([excluded])}, which holds a file every agent opens first (${formatCodeList(FIRST_READ)}). Remove the entry.`,
                },
            ];
        const isRuleMatch = paths.some((path) => {
            const rulePath = `${GSPOT_PATHS.rules}/${path}`;
            const folder = stripTrailingSlashes(excluded);
            return isInFolder(rulePath, folder);
        });
        if (isRuleMatch) return [];
        const near = selectSimilarNames(
            excluded,
            paths.map((path) => `${GSPOT_PATHS.rules}/${path}`),
        );
        const suggestion = near.length === 0 ? '' : ` Did you mean ${formatCodeList(near)}?`;
        return [
            {
                keyPath,
                message: `[rule_files] exclude names ${formatCodeList([excluded])}, which matches no rule.${suggestion}`,
            },
        ];
    });
}
