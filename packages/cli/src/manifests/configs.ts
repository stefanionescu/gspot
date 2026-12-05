import { posix } from 'node:path';
import type { Config, ConfigTargets, Configuration } from '#cli/types/manifests.ts';

export function extractConfigName(file: string): string {
    const name = posix.basename(file);
    const dot = name.indexOf('.');
    return dot === -1 ? name : name.slice(0, dot);
}

/**
List the configs that `{config_file:<name>}` names, each with the configuration that writes it, in the order of the
configurations.
*/
export function listNamedConfigs(
    configurations: readonly Configuration[],
    name: string,
): Array<{ config: Config; configuration: string }> {
    return configurations.flatMap((configuration) =>
        configuration.configs
            .filter((config) => extractConfigName(config.file) === name)
            .map((config) => ({ config, configuration: configuration.name })),
    );
}

export function getConfigTarget(scopePath: string, config: Config, configs: ConfigTargets): string {
    const failure = configs.failures.get(scopePath)?.get(config.target);
    if (failure !== undefined) throw failure;
    return config.per_scope ? (configs.targets.get(scopePath)?.get(config.target) ?? config.target) : config.target;
}

/**
Get where a config file puts its pointer for the files of a scope. The path starts at the scope folder, or at the root
for a pointer with overrides or a config file that is not built per scope.

@param folder a folder pattern of the pointer, or an empty string for a pointer without folders.
*/
export function getPointerPath(config: Config, scopePath: string, folder: string): string | undefined {
    const { pointer } = config;
    if (pointer === undefined) return undefined;
    return posix.join(config.per_scope && pointer.overrides !== true ? scopePath : '', folder, pointer.path);
}

/**
List where a config file puts its pointer for the files of a scope. A pointer with folders gives one pattern for each
folder pattern, because files get their kind before gspot can list the folders that hold them.
*/
export function listPointerPatterns(config: Config, scopePath: string): string[] {
    return (config.pointer?.folders ?? ['']).flatMap((folder) => getPointerPath(config, scopePath, folder) ?? []);
}
