import { compareText } from '#cli/system/text/order.ts';
import { OPERATING_SYSTEMS } from '#cli/config/system.ts';
import type { Tool, Check, Configuration } from '#cli/types/manifests.ts';

export function listToolNames(configurations: Configuration[]): Set<string> {
    return new Set(configurations.flatMap((configuration) => configuration.tools.map((tool) => tool.name)));
}

export function listDistinctTools(configurations: Configuration[]): Tool[] {
    const tools = new Map<string, Tool>();
    for (const configuration of configurations)
        for (const tool of configuration.tools) {
            if (!tools.has(tool.name)) tools.set(tool.name, tool);
        }
    return tools
        .values()
        .toArray()
        .toSorted((first, second) => compareText(first.name, second.name));
}

export function findTool(configurations: Iterable<Configuration>, name: string): Tool | undefined {
    for (const configuration of configurations) {
        const tool = configuration.tools.find((declaration) => declaration.name === name);
        if (tool !== undefined) return tool;
    }
    return undefined;
}

/**
Find the tool that runs the program of a check, such as a [[command_check]]: the tool that a configuration declares under
that name, or else the program on the PATH.

@returns `undefined` when the check names no program.
*/
export function findCheckTool(
    configurations: Iterable<Configuration>,
    check: Pick<Check, 'tool' | 'command'>,
): Tool | undefined {
    const name = check.tool ?? check.command?.[0];
    if (name === undefined) return undefined;
    return getCommandTool(configurations, name);
}

export function getCommandTool(configurations: Iterable<Configuration>, name: string): Tool {
    const tool = findTool(configurations, name);
    if (tool !== undefined) return tool;
    return { name, kind: 'program', system: true, installers: {} };
}

/**
Get a tool that gspot ships by its name.

@throws Error when no configuration declares it.
*/
export function getTool(configurations: Iterable<Configuration>, name: string): Tool {
    const tool = findTool(configurations, name);
    if (tool === undefined) throw new Error(`No configuration declares the tool ${name}.`);
    return tool;
}

const host = OPERATING_SYSTEMS.find(({ nodeName }) => nodeName === process.platform);
export const hostPlatform = host?.name ?? process.platform;

export function findMissingBuild(tool: Tool): string | undefined {
    const builds: readonly string[] | undefined = tool.builds;
    if (builds === undefined || builds.includes(hostPlatform)) return undefined;
    return host?.label ?? hostPlatform;
}
