import type { Host } from '#cli/types/tools.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { OPERATING_SYSTEMS } from '#cli/config/system.ts';

export function findMissingBuild(tool: Tool, host: Host): string | undefined {
    if (tool.builds === undefined) return undefined;
    const { platform } = host;
    const named: readonly string[] = tool.builds;
    return named.includes(platform)
        ? undefined
        : (OPERATING_SYSTEMS.find((system) => system.name === platform)?.label ?? platform);
}
