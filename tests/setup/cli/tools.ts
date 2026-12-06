import { spyOn } from 'bun:test';
import { tmpdir } from 'node:os';
import { join, basename } from 'node:path';
import { getTool } from '#cli/manifests/tools.ts';
import { stringify } from '@decimalturn/toml-patch';
import * as mise from '#cli/tools/programs/mise.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { findMissingBuild } from '#cli/tools/host-builds.ts';
import type { ToolProjectFiles } from '#tests/types/setup.ts';
import { listHostCheckTools } from '#cli/engine/plan/tools.ts';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { listMisePins, listPackagePins } from '#cli/tools/pins.ts';
import type { Tool, Configuration } from '#cli/types/manifests.ts';
import { buildToolInstall } from '#cli/tools/installers/install.ts';
import { SHARED_GRAMMARS } from '#tests/setup/runner/run-folder.ts';
import { open, mkdir, readFile, writeFile } from 'node:fs/promises';
import { GSPOT_PATHS, GSPOT_INSTALL } from '#cli/config/manifests.ts';
import { PYTHON_TOOL_PROJECT } from '#cli/config/tools/installers.ts';
import { writeProgramCommand } from '#tests/setup/system/programs.ts';
import { UNPINNED_NPM_MESSAGE } from '#tests/config/setup/programs.ts';
import { GSPOT_FOLDER, OPERATING_SYSTEMS } from '#cli/config/system.ts';
import { listExecutableNames } from '#cli/system/processes/programs.ts';
import { selectLockfileName } from '#cli/tools/installers/npm/lockfiles.ts';
import { fakeCommands, fakeExecutableLookup } from '#tests/setup/system/fakes.ts';
import type { Session, NpmToolInstall, ToolPackageManager } from '#cli/types/tools.ts';

export async function readToolProjectFiles(
    root: string,
    packageManager: ToolPackageManager['name'] | 'uv',
): Promise<ToolProjectFiles> {
    const isPython = packageManager === 'uv';
    const lockfilePath = join(root, GSPOT_FOLDER, isPython ? 'uv.lock' : selectLockfileName(packageManager));
    await using lockfile = await open(lockfilePath, 'r');
    const attributes = await lockfile.stat();
    return {
        projectFile: await readFile(join(root, GSPOT_FOLDER, isPython ? 'pyproject.toml' : 'package.json')),
        lockfilePath,
        lockfile: await lockfile.readFile(),
        mode: attributes.mode,
    };
}

export async function buildNpmToolInstall(session: Session): Promise<NpmToolInstall> {
    const install = await buildToolInstall(session, { checkTools: listHostCheckTools(session), rerun: GSPOT_INSTALL });
    const { toolPackageManager } = install;
    if (toolPackageManager === undefined) throw new Error('The sandbox package.json names no package packageManager.');
    return { ...install, toolPackageManager };
}

export function buildToolLockfiles(configurations: Configuration[]): Record<string, string> {
    const dependencies = listPackagePins(configurations).npm;
    const python = { ...PYTHON_TOOL_PROJECT, dependencies: listPackagePins(configurations).python };
    return {
        [GSPOT_PATHS.miseLockfile]: stringify({
            tools: Object.fromEntries(
                listMisePins(configurations).map((pin) => [
                    pin.name,
                    [
                        {
                            version: pin.version,
                            ...Object.fromEntries(
                                Object.entries(pin.checksums).map(([platform, checksum]) => [
                                    `platforms.${platform}`,
                                    {
                                        url: 'https://github.com/example/tool/releases/download/v1.0.0/tool.tar.gz',
                                        checksum,
                                    },
                                ]),
                            ),
                        },
                    ],
                ]),
            ),
        }),
        '.gspot/bun.lock': JSON.stringify({
            workspaces: { '': { devDependencies: dependencies } },
            packages: Object.fromEntries(
                Object.entries(dependencies).map(([name, version]) => [
                    name,
                    [`${name}@${version}`, '', {}, 'sha512-YQ=='],
                ]),
            ),
        }),
        [GSPOT_PATHS.uvLockfile]: stringify({
            version: 1,
            'requires-python': python['requires-python'],
            options: { 'exclude-newer-span': 'P7D' },
            package: [
                {
                    name: python.name,
                    version: python.version,
                    source: { virtual: '.' },
                    metadata: {
                        'requires-dist': python.dependencies.map((pin) => {
                            const [name, version] = pin.split('==', 2);
                            return { name, specifier: `==${version!}` };
                        }),
                    },
                },
            ],
        }),
    };
}

/**
Answer the lookup of each shipped tool that the names give with a program in one test folder, and its version command
with the version or minimum version of the tool. A program with an npm package gets an empty file there: to find the
package version, gspot follows the program through links, which fails on a missing file.
*/
export function fakeToolExecutables(names: readonly string[]): DisposableStack {
    const tools = names.map((name) => getTool(readConfigurations().values(), name));
    const resources = new DisposableStack();
    const folder = join(tmpdir(), 'test-tools');
    mkdirSync(folder, { recursive: true });
    for (const tool of tools) {
        if (tool.kind === 'program' && tool.installers['npm'] !== undefined) writeFileSync(join(folder, tool.name), '');
    }
    resources.use(
        fakeExecutableLookup((name) => {
            if (name === 'mise') return null;
            return tools.some((tool) => tool.name === name) ? join(folder, name) : undefined;
        }),
    );
    resources.use(spyOn(mise, 'readToolBinList').mockResolvedValue({ folders: [folder] }));
    const findVersionPin = (command: readonly string[]): Tool | undefined => {
        const pin = tools.find((tool) => listExecutableNames(tool.name).includes(basename(command[0] ?? '')));
        const versionCommand = pin?.version_command ?? ['--version'];
        return command.slice(1).join(' ') === versionCommand.join(' ') ? pin : undefined;
    };
    resources.use(
        fakeCommands(
            (command) => findVersionPin(command) !== undefined,
            (command) => {
                const pin = findVersionPin(command);
                const version = pin?.version ?? pin?.min_version;
                return version === undefined
                    ? Promise.reject(new Error(`The test has no declared version for ${String(command[0])}.`))
                    : Promise.resolve({ code: 0, stdout: version, stderr: '', end: 'exited', duration: 1 });
            },
        ),
    );
    return resources;
}

export async function fakeNpmTool(root: string, tool: string): Promise<Tool> {
    const declaration = getTool(readConfigurations().values(), tool);
    const installer = declaration.installers['npm'];
    if (installer === undefined) throw new Error(`The tool ${tool} has no npm installer.`);
    if (declaration.version === undefined) throw new Error(UNPINNED_NPM_MESSAGE);
    await fakeNpmPackage(root, {
        name: installer.name,
        version: declaration.version,
        bin: tool,
        toolArguments: ['--line', declaration.version],
    });
    return declaration;
}

export function buildPythonToolFiles(tool: string): Record<string, string> {
    const declaration = getTool(readConfigurations().values(), tool);
    const name = declaration.installers.pypi?.name;
    if (name === undefined) throw new Error(`The tool ${tool} has no PyPI installer.`);
    const folder = `${name}-${String(declaration.version)}.dist-info`;
    return { [`${GSPOT_PATHS.pythonEnvironment}/lib/python3/site-packages/${folder}/METADATA`]: '' };
}

export async function fakeNpmPackage(
    root: string,
    npmPackage: { name: string; version: string; toolArguments: string[]; bin?: string },
): Promise<void> {
    const { name, version, toolArguments, bin = name } = npmPackage;
    const path = join(root, GSPOT_PATHS.nodeModules, name);
    await mkdir(path, { recursive: true });
    await writeFile(join(path, 'package.json'), JSON.stringify({ name, version }));
    await writeProgramCommand(root, `${GSPOT_PATHS.nodeModules}/.bin/${bin}`, 'fakes/tool', ...toolArguments);
}

export function hasToolBuild(name: string): boolean {
    const operatingSystem =
        OPERATING_SYSTEMS.find((platform) => platform.nodeName === process.platform)?.name ?? process.platform;
    const pin = getTool(readConfigurations().values(), name);
    return findMissingBuild(pin, { platform: operatingSystem, arch: process.arch }) === undefined;
}

/**
Answer a grammar download with the grammar that the test run downloaded into the shared folder.
*/
export function serveGrammar(request: Parameters<typeof fetch>[0]): Promise<Response> {
    const address = request instanceof Request ? request.url : request.toString();
    const name = basename(address, '.wasm').slice('tree-sitter-'.length);
    const bytes = readFileSync(join(SHARED_GRAMMARS, `${name}.wasm`));
    return Promise.resolve(new Response(bytes));
}
