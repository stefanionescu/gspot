import { compareText } from '#cli/system/text/order.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { UV_PROGRAM, NODE_PROGRAM } from '#cli/config/system.ts';
import type { Tool, Configuration } from '#cli/types/manifests.ts';
import { getTool, listDistinctTools } from '#cli/manifests/tools.ts';
import type { Session, PackagePin, MiseToolPin, PackagePins } from '#cli/types/tools.ts';

export function listMisePins(configurations: Configuration[]): MiseToolPin[] {
    const tools = listDistinctTools(configurations);
    const pins = tools.flatMap((tool) => findMisePin(tool) ?? []);
    if (
        tools.some((tool) => findPackagePin(tool)?.kind === 'python') &&
        tools.every((tool) => tool.name !== UV_PROGRAM)
    )
        pins.push(getUvPin());
    return pins;
}

export function getUvPin(): MiseToolPin {
    const pin = findMisePin(getTool(readConfigurations().values(), UV_PROGRAM));
    if (pin === undefined) throw new Error('The uv manifest has no mise pin.');
    return pin;
}

export function findMisePin(tool: Tool): MiseToolPin | undefined {
    if (tool.system === true || findPackagePin(tool) !== undefined) return undefined;
    return tool.installers.mise;
}

export function listPackagePins(configurations: Configuration[]): PackagePins {
    const npm: Array<[string, string]> = [];
    const python: string[] = [];
    for (const tool of listDistinctTools(configurations)) {
        const installation = findPackagePin(tool);
        if (installation === undefined) continue;
        if (installation.kind === 'npm') npm.push([installation.name, installation.version]);
        else python.push(`${installation.name}==${installation.version}`);
    }
    return {
        npm: Object.fromEntries(npm.toSorted(([first], [second]) => compareText(first, second))),
        python,
    };
}

/**
List the npm packages of the tool project: the plugin packages that the scopes name, then the npm tools. The settings
schema gives each plugin package a version, and settings validation refuses a package at two versions.
*/
export function listNpmProjectPins(session: Pick<Session, 'scopes' | 'toolConfigurations'>): PackagePins['npm'] {
    const plugins = session.scopes.flatMap(({ settings }) => [
        ...(settings.tables['tools.eslint']?.plugins ?? []),
        ...(settings.tables['tools.stylelint']?.plugins ?? []),
    ]);
    const pluginPins = plugins.flatMap(({ package: name, version }) =>
        name === undefined ? [] : [[name, version as string] as const],
    );
    return { ...Object.fromEntries(pluginPins), ...listPackagePins(session.toolConfigurations).npm };
}

export function findPackagePin(tool: Tool): PackagePin | undefined {
    const python = tool.installers.pypi;
    if (python !== undefined && tool.system !== true)
        return { kind: 'python', name: python.name, version: python.version };
    const npm = tool.installers['npm'];
    if (npm?.version === undefined) return undefined;
    return {
        kind: 'npm',
        name: npm.name,
        version: npm.version,
        requires: [[NODE_PROGRAM], tool.requires].flatMap((peers) => peers ?? []),
    };
}
