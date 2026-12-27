import { realpathSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { runTool } from '#cli/tools/run.ts';
import { remember } from '#cli/system/cache.ts';
import { listMisePins } from '#cli/tools/pins.ts';
import { findLocalPath } from '#cli/system/paths.ts';
import { openFileSystem } from '#cli/system/files/open.ts';
import { miseToolSourcesSchema } from '#cli/schemas/tools.ts';
import { buildMiseProject } from '#cli/tools/project-files.ts';
import { formatOutputTail } from '#cli/system/processes/run.ts';
import { PYTHON_EXECUTABLE } from '#cli/config/tools/programs.ts';
import type { RunCache, SpawnResult } from '#cli/types/system.ts';
import { listProgramPaths } from '#cli/system/processes/programs.ts';
import { parseToolOutput } from '#cli/parsers/formats/tool-output.ts';
import { LINE_BREAK, GSPOT_FOLDER, MISE_PROGRAM } from '#cli/config/system.ts';
import { GSPOT_PATHS, GSPOT_INSTALL, MISE_CONFIG_FILE } from '#cli/config/manifests.ts';
import type { MiseTrust, ProgramPaths, ToolRunOptions, ToolLookupSession } from '#cli/types/tools.ts';

import {
    MISE_WHICH,
    MISE_CONFIG_NAMES,
    MISE_PROJECT_FILES,
    MISE_CONFIG_PREFIXES,
    MISE_PROJECT_MESSAGE,
    MISE_BIN_PATHS_COMMAND,
    MISE_STALE_PROJECT_MESSAGE,
    MISE_TOOL_SOURCE_ARGUMENTS,
    MISE_CEILING_PATHS_VARIABLE,
    MISE_TRUSTED_PATHS_VARIABLE,
} from '#cli/config/tools/mise.ts';

const MISE_BIN_PATHS = Symbol('mise bin paths');
const MISE_PRESENCE = Symbol('mise presence');

async function findPythonSource(spawn: ToolRunOptions): Promise<string | undefined> {
    const listed = await runTool([MISE_PROGRAM, ...MISE_TOOL_SOURCE_ARGUMENTS, PYTHON_EXECUTABLE], spawn);
    if (listed.code !== 0) return undefined;
    return parseToolOutput(MISE_PROGRAM, listed.stdout, miseToolSourcesSchema)[0]?.source?.path;
}

export function isMiseOnPath(toolCache: RunCache): boolean {
    return remember(toolCache, MISE_PRESENCE, MISE_PROGRAM, () => {
        const [path] = listProgramPaths(MISE_PROGRAM);
        return path !== undefined;
    });
}

export function formatMiseFailure(subcommand: string, result: SpawnResult): string {
    const detail = formatOutputTail({ stdout: '', stderr: result.stderr }, '');
    const exitStatus = result.signal === undefined ? `exit ${String(result.code)}` : `stopped by ${result.signal}`;
    const failure = `mise ${subcommand} failed (${exitStatus})`;
    return detail === '' ? `${failure}.` : `${failure}: ${detail}`;
}

/**
Build the variables that let one mise call read the mise tool project. mise may read it only when it holds the bytes
that gspot generates and no other mise config file sits in .gspot. mise then reads no config of the repository above.
A refusal names `rerun`, the command that repeats the run.
*/
export function buildMiseTrust(root: string, project: string, rerun: string): MiseTrust {
    const fileSystem = openFileSystem(root);
    if (fileSystem.read(GSPOT_PATHS.miseProject)?.bytes.toString('utf8') !== project)
        return { refusal: MISE_STALE_PROJECT_MESSAGE.replace('<command>', () => rerun) };
    const names = fileSystem.list(GSPOT_FOLDER);
    const configNames = names.filter(
        (name) => MISE_CONFIG_NAMES.has(name) || MISE_CONFIG_PREFIXES.some((prefix) => name.startsWith(prefix)),
    );
    if (configNames.some((name) => !MISE_PROJECT_FILES.has(name)))
        return { refusal: MISE_PROJECT_MESSAGE.replace('<command>', () => rerun) };
    const folder = realpathSync(join(root, GSPOT_FOLDER));
    return {
        variables: {
            [MISE_TRUSTED_PATHS_VARIABLE]: join(folder, MISE_CONFIG_FILE),
            [MISE_CEILING_PATHS_VARIABLE]: dirname(folder),
        },
    };
}

export async function readMiseBinPaths(
    root: string,
    toolNames: string[],
    options: {
        timeoutSeconds: number;
        project: string;
        rerun: string;
        cancelSignal?: AbortSignal | undefined;
        steps?: Array<readonly string[]>;
    },
): Promise<ProgramPaths> {
    if (toolNames.length === 0) return { paths: [] };
    const trust = buildMiseTrust(root, options.project, options.rerun);
    if ('refusal' in trust) return { paths: [], failure: trust.refusal };
    const command = [...MISE_BIN_PATHS_COMMAND, ...toolNames];
    options.steps?.push(command);
    const result = await runTool(command, {
        cwd: join(root, GSPOT_FOLDER),
        timeoutSeconds: options.timeoutSeconds,
        env: trust.variables,
        cancelSignal: options.cancelSignal,
    });
    options.cancelSignal?.throwIfAborted();
    return result.code === 0
        ? { paths: result.stdout.trim().split(LINE_BREAK).filter(Boolean) }
        : { paths: [], failure: formatMiseFailure(MISE_BIN_PATHS_COMMAND[1], result) };
}

/**
Find the Python that a mise config file of the repository sets for a folder. A Python that only a config file above the
repository names does not count, because the repository does not ask for it.
*/
export async function findRepositoryPython(
    root: string,
    cwd: string,
    options: { timeoutSeconds: number; cancelSignal?: AbortSignal | undefined },
): Promise<string | undefined> {
    const spawn = { cwd, ...options };
    const source = await findPythonSource(spawn);
    if (source === undefined) return undefined;
    if (findLocalPath(root, source) === undefined) return undefined;
    const found = await runTool([MISE_PROGRAM, MISE_WHICH, PYTHON_EXECUTABLE], spawn);
    const python = found.stdout.trim();
    return found.code === 0 && python !== '' ? python : undefined;
}

export function readToolBinPaths(session: ToolLookupSession): Promise<ProgramPaths> {
    return remember(session.toolCache, MISE_BIN_PATHS, session.workTree, async () => {
        if (!isMiseOnPath(session.toolCache)) return { paths: [] };
        const pins = listMisePins(session.toolConfigurations);
        return readMiseBinPaths(session.workTree, [...new Set(pins.map((pin) => pin.name))], {
            timeoutSeconds: session.settings.tool_timeout_seconds,
            cancelSignal: session.cancelSignal,
            project: buildMiseProject(session.toolConfigurations).content,
            // A lookup reports its failure only where gspot.toml exists, so gspot install repeats it.
            rerun: GSPOT_INSTALL,
        });
    });
}
