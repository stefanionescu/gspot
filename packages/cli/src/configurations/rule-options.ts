import { getTool } from '#cli/manifests/tools.ts';
import { GspotError } from '#cli/system/errors.ts';
import { listIgnoredRules } from '#cli/settings/tables.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import type { SourcedConfig, PlannedConfig, RuleOptionsRun } from '#cli/types/configurations/shared.ts';

export function assertRunningRuleOptions({ configured, running, allLevelRules, level }: RuleOptionsRun): void {
    const refused = configured.filter((rule) => !running.has(rule));
    if (refused.length === 0) return;
    throw new GspotError(
        'settings',
        refused
            .map((rule) =>
                allLevelRules.has(rule)
                    ? `${rule} runs only at level all. gspot sets options only for the rules that run at level ${level}.`
                    : `gspot does not run ${rule} at level ${level}, so it takes no options.`,
            )
            .join('\n'),
    );
}

/**
Split the rules that a generated config turns off by their source: the ignores of the scope, the rules that the tool
turns off at every level, and the rules that the tool turns off at the planned level.
*/
export function splitDisabledRules(
    planned: Pick<PlannedConfig, 'configuration' | 'scope' | 'level'> & { config: Pick<SourcedConfig, 'tool'> },
): { ignored: string[]; always: string[]; levelOff: string[] } {
    const { config, configuration, scope, level } = planned;
    const tools = config.tool.map((name) => getTool(readConfigurations().values(), name));
    const checks = configuration.checks.filter((check) => {
        const tool = check.tool ?? check.command?.[0];
        return tool !== undefined && config.tool.includes(tool);
    });
    return {
        ignored: checks.flatMap((check) => listIgnoredRules(scope, check.id)),
        always: tools.flatMap(({ off }) => off?.always ?? []),
        levelOff: level === 'all' ? [] : tools.flatMap(({ off }) => off?.basic ?? []),
    };
}
