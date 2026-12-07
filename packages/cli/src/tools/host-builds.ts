import type { Host } from '#cli/types/tools.ts';
import type { Tool } from '#cli/types/manifests.ts';
import { OPERATING_SYSTEMS } from '#cli/config/system.ts';

// The machine that runs gspot, with its operating system named as the manifests name it. It stays the same for the
// whole run, so gspot reads it once.
export const host: Host = {
    platform: OPERATING_SYSTEMS.find((system) => system.nodeName === process.platform)?.name ?? process.platform,
    arch: process.arch,
};

export function findMissingBuild(tool: Tool, system: Host): string | undefined {
    if (tool.builds === undefined) return undefined;
    const { platform } = system;
    const named: readonly string[] = tool.builds;
    return named.includes(platform)
        ? undefined
        : (OPERATING_SYSTEMS.find((system) => system.name === platform)?.label ?? platform);
}
