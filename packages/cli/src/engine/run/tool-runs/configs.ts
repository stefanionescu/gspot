import { GspotError } from '#cli/system/errors.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import type { Config } from '#cli/types/manifests.ts';
import { compareText } from '#cli/system/text/order.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import type { CheckSession } from '#cli/types/engine/run.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { isConfigurationSelected } from '#cli/settings/scopes.ts';
import { listGeneratedPaths } from '#cli/repository/files/classify.ts';
import { formatUnselectedConfiguration } from '#cli/manifests/select.ts';
import { getConfigTarget, extractConfigName } from '#cli/manifests/configs.ts';
import { CONFIG_PLACEHOLDER, POINTER_PLACEHOLDER } from '#cli/config/engine.ts';

function listConfigs(planned: PlannedCheck): Array<{ config: Config; configuration: string }> {
    const own = planned.scope.configurations.filter((configuration) =>
        configuration.checks.some((check) => check.id === planned.check.id),
    );
    return [...own, ...readConfigurations().values()].flatMap(({ name, configs }) =>
        configs.map((config) => ({ config, configuration: name })),
    );
}

export function selectPointerPath(session: CheckSession, scopePath: string, name: string): string {
    const path = joinScope(scopePath, name);
    const generated = listGeneratedPaths(session.repository.files);
    return !generated.has(path) && generated.has(name) ? name : path;
}

export function getConfigPath(session: CheckSession, planned: PlannedCheck, name: string): string {
    const matches = listConfigs(planned).filter(({ config }) => extractConfigName(config.file) === name);
    const [first] = matches;
    if (first === undefined)
        throw new GspotError(
            'settings',
            `Check ${planned.check.id} names {config_file:${name}} and no configuration writes it.`,
        );
    const selected =
        matches.find(({ configuration }) => isConfigurationSelected([planned.scope], configuration)) ??
        matches.find(({ configuration }) => isConfigurationSelected(session.scopes, configuration));
    if (selected === undefined)
        throw new GspotError(
            'settings',
            formatUnselectedConfiguration(`{config_file:${name}} in ${planned.check.id}`, first.configuration),
        );
    return getConfigTarget(planned.scope.path, selected.config, session.generation.buildConfigs(session));
}

export function listCommandConfigs(session: CheckSession, planned: PlannedCheck, command: readonly string[]): string[] {
    const words = [...command, ...(planned.check.env === undefined ? [] : Object.values(planned.check.env))];
    const scopePath = planned.scope.path;
    return [
        ...new Set(
            words.flatMap((segment) => {
                const configured = segment
                    .matchAll(CONFIG_PLACEHOLDER)
                    .map((match) => match.groups?.['name'])
                    .filter((name) => name !== undefined)
                    .map((name) => getConfigPath(session, planned, name))
                    .toArray();
                const pointed = segment
                    .matchAll(POINTER_PLACEHOLDER)
                    .map((match) => match.groups?.['name'])
                    .filter((name) => name !== undefined)
                    .map((name) => selectPointerPath(session, scopePath, name))
                    .toArray();
                return [...configured, ...pointed];
            }),
        ),
    ].toSorted((left, right) => compareText(left, right));
}

export function listCopyFiles(session: CheckSession, planned: PlannedCheck, command: string[]): string[] {
    const scopePath = planned.scope.path;
    const owned = (planned.configuration?.configs ?? []).map((config) =>
        getConfigTarget(scopePath, config, session.generation.buildConfigs(session)),
    );
    return [
        ...new Set([
            ...planned.files.map(({ path }) => path),
            ...listCommandConfigs(session, planned, command),
            ...owned,
        ]),
    ];
}
