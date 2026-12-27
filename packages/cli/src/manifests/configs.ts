import { posix } from 'node:path';
import type { ConfigFile, ConfigTargets, Configuration } from '#cli/types/manifests.ts';

export function getConfigName(file: string): string {
    const name = posix.basename(file);
    const dot = name.indexOf('.');
    return dot === -1 ? name : name.slice(0, dot);
}

/**
List the configs that `{config_file:<name>}` names.
*/
export function listNamedConfigs(
    configurations: readonly Configuration[],
    name: string,
): Array<{ config: ConfigFile; configuration: string }> {
    return configurations.flatMap((configuration) =>
        configuration.configs
            .filter((config) => getConfigName(config.file) === name)
            .map((config) => ({ config, configuration: configuration.name })),
    );
}

export function getConfigTarget(scopePath: string, config: ConfigFile, configs: ConfigTargets): string {
    const failure = configs.failures.get(scopePath)?.get(config.path);
    if (failure !== undefined) throw failure;
    return config.per_scope ? (configs.targets.get(scopePath)?.get(config.path) ?? config.path) : config.path;
}

/**
Get where a config file puts its pointer for the files of a scope.

@param folder a folder pattern of the pointer, or an empty string for a pointer without folders.
*/
export function getPointerPath(config: ConfigFile, scopePath: string, folder: string): string | undefined {
    const { pointer } = config;
    if (pointer === undefined) return undefined;
    return posix.join(config.per_scope && pointer.overrides !== true ? scopePath : '', folder, pointer.path);
}
