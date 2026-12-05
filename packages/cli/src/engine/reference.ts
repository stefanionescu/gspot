import { canIgnoreRule } from '#cli/engine/rules.ts';
import { OPERATING_SYSTEMS } from '#cli/config/system.ts';
import { formatIgnoreCommand } from '#cli/settings/ignores.ts';
import { WEAKENINGS_CHECK } from '#cli/config/settings/file.ts';
import { findToolName, getCommandTool } from '#cli/manifests/tools.ts';
import type { CheckCode, CheckDescription } from '#cli/types/engine.ts';
import type { Tool, Check, Configuration } from '#cli/types/manifests.ts';
import { PATH_PLACEHOLDER, COMMENT_BLIND_ARGUMENTS, SETTING_ONLY_PLACEHOLDER } from '#cli/config/engine.ts';

function listCheckSystems(check: Check, tool: Tool | undefined): string[] | undefined {
    const limits = tool?.builds ?? check.operating_systems;
    return limits === undefined
        ? undefined
        : OPERATING_SYSTEMS.filter(
              ({ name }) => (check.operating_systems?.includes(name) ?? true) && (tool?.builds?.includes(name) ?? true),
          ).map(({ label }) => label);
}

function findCheckSuppression(check: Check, tool: Tool | undefined): Tool['suppression'] {
    const isCommentBlind = check.command?.some((argument) => COMMENT_BLIND_ARGUMENTS.has(argument)) === true;
    return isCommentBlind ? undefined : tool?.suppression;
}

function formatRuleIgnore(check: Check, explanations: CheckCode['explanations']): string | undefined {
    if (!canIgnoreRule(check, explanations === undefined ? undefined : { explanations })) return undefined;
    const rule = explanations === undefined ? undefined : Object.keys(explanations).at(0);
    return formatIgnoreCommand('ignore', { check: check.id, rule: rule ?? '<rule>' });
}

export function buildCheckDescription(
    check: Check,
    configurations: Configuration[],
    explanations: CheckCode['explanations'],
): CheckDescription {
    const toolName = findToolName(check);
    const tool = toolName === undefined ? undefined : getCommandTool(configurations, toolName);
    const tools = [toolName, ...(check.secondary_tools ?? [])].filter((name): name is string => name !== undefined);
    return {
        toolName,
        tools,
        programs: tools.map((name) => {
            const setting = SETTING_ONLY_PLACEHOLDER.exec(name)?.groups?.['name'];
            return setting === undefined ? name : `the command in \`${setting}\``;
        }),
        systems: listCheckSystems(check, tool),
        needs: check.needs ?? [],
        minVersions: Object.fromEntries(
            tools
                .map((name) => getCommandTool(configurations, name))
                .flatMap((pin) => (pin.min_version === undefined ? [] : [[pin.name, pin.min_version]])),
        ),
        turnOff: {
            paths:
                check.id === WEAKENINGS_CHECK
                    ? null
                    : formatIgnoreCommand('ignore', { check: check.id, paths: [PATH_PLACEHOLDER] }),
            rule: formatRuleIgnore(check, explanations),
        },
        suppression: findCheckSuppression(check, tool),
        crashPattern: tool?.crash_pattern,
    };
}
