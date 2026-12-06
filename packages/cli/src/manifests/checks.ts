import { GspotError } from '#cli/system/errors.ts';
import { getConfigName } from '#cli/manifests/configs.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { formatCodeList, selectSimilarNames } from '#cli/system/text/messages.ts';
import type { Check, Configuration, ConfigurationCheck } from '#cli/types/manifests.ts';

export const shipped: { checks?: Map<string, ConfigurationCheck> } = {};

export function listChecksById(configurations: Iterable<Configuration>): Map<string, ConfigurationCheck> {
    const checks = new Map<string, ConfigurationCheck>();
    for (const configuration of configurations) {
        for (const check of configuration.checks) {
            checks.set(check.id, { check, configuration });
        }
    }
    return checks;
}

export function assertCheckExists(checkId: string, commandChecks: Readonly<Record<string, Check>> | undefined): void {
    shipped.checks ??= listChecksById(readConfigurations().values());
    const checkIds = [...shipped.checks.keys(), ...(commandChecks === undefined ? [] : Object.keys(commandChecks))];
    if (checkIds.includes(checkId)) return;
    const near = selectSimilarNames(checkId, checkIds);
    const suggestion = near.length === 0 ? '' : ` Did you mean ${formatCodeList(near)}?`;
    throw new GspotError('arguments', `There is no check called ${checkId}.${suggestion}`);
}

/**
Find a check by its id among the command checks of the user's repository, then among the checks that gspot ships.

@param commandChecks undefined when the user's repository has no settings file.
@returns the check, with the configuration that ships it when one does.
*/
export function findCheck(
    checkId: string,
    commandChecks: Readonly<Record<string, Check>> | undefined,
): { check: Check; configuration: Configuration | undefined } | undefined {
    const commandCheck = commandChecks?.[checkId];
    if (commandCheck !== undefined) return { check: commandCheck, configuration: undefined };
    shipped.checks ??= listChecksById(readConfigurations().values());
    return shipped.checks.get(checkId);
}

/**
Check whether a per-file check of a general or always-selected configuration runs once at the root. A check that reads
a scope config file does not.
*/
export function isRootOnlyCheck(configuration: Configuration | undefined, check: Check): boolean {
    if (configuration === undefined) return true;
    const isEveryScope = configuration.group === 'general' || configuration.always_selected;
    if (!isEveryScope || configuration.files.languages || check.runs === 'scope') return false;
    const command = [...(check.command ?? []), ...(check.env === undefined ? [] : Object.values(check.env))];
    return configuration.configs.every(
        (config) =>
            !(
                config.per_scope &&
                (config.check.includes(check.id) ||
                    command.some((argument) => argument.includes(`{config_file:${getConfigName(config.file)}}`)))
            ),
    );
}
