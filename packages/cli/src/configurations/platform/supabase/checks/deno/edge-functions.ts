import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CheckStop } from '#cli/system/errors.ts';
import { join, posix, relative } from 'node:path';
import { getTable } from '#cli/settings/tables.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import type { SpawnResult } from '#cli/types/system.ts';
import { CONFIG_FLAG } from '#cli/config/tools/programs.ts';
import type { CheckSession } from '#cli/types/engine/run.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { runCheckTool } from '#cli/engine/run/tool-runs/tool.ts';
import { isInside, convertToPosixPath } from '#cli/system/paths.ts';
import { DENO_CONFIG_FILES } from '#cli/config/configurations/shared.ts';
import type { FunctionEntrypoint, SupabaseProjectFile } from '#cli/types/configurations/platform.ts';

import {
    SHARED_PREFIX,
    FILE_URL_PREFIX,
    FUNCTION_ENTRYPOINT,
    DENO_IMPORT_MAP_FLAG,
    SUPABASE_PROJECT_FILE,
} from '#cli/config/configurations/supabase.ts';

function buildDenoJsonArguments(root: string, folder: string, importMap: string | undefined): string[] {
    const path = DENO_CONFIG_FILES.map((name) => join(root, folder, name)).find(
        (configPath) => statSync(configPath, { throwIfNoEntry: false }) !== undefined,
    );
    if (path !== undefined) return [CONFIG_FLAG, path];
    return importMap === undefined ? [] : [DENO_IMPORT_MAP_FLAG, join(root, importMap)];
}

function addConfiguredFunctions(
    planned: PlannedCheck,
    functions: NonNullable<SupabaseProjectFile['functions']>,
    entrypoints: Map<string, FunctionEntrypoint>,
): void {
    const base = getTable(planned.scope.settings, 'supabase').functions_folder;
    const configured = Object.entries(functions).filter(([name]) => !name.startsWith(SHARED_PREFIX));
    const projectFolder = posix.dirname(SUPABASE_PROJECT_FILE);
    for (const [name, settings] of configured) {
        const folder = posix.join(base, name);
        const path =
            settings.entrypoint === undefined
                ? entrypoints.get(folder)?.path
                : joinScope(planned.scope.path, posix.join(projectFolder, settings.entrypoint));
        if (path === undefined) continue;
        const importMap =
            settings.import_map === undefined
                ? undefined
                : joinScope(planned.scope.path, posix.join(projectFolder, settings.import_map));
        entrypoints.set(folder, { path, importMap });
    }
}

function listDefaultEntrypoints(planned: PlannedCheck): Map<string, FunctionEntrypoint> {
    const base = getTable(planned.scope.settings, 'supabase').functions_folder;
    const entrypoints = new Map<string, FunctionEntrypoint>();
    for (const { path } of planned.files) {
        const folder = posix.dirname(path);
        if (
            !path.startsWith(`${base}/`) ||
            !FUNCTION_ENTRYPOINT.test(path) ||
            folder.split('/').length !== base.split('/').length + 1 ||
            posix.basename(folder).startsWith(SHARED_PREFIX)
        )
            continue;
        if (!entrypoints.has(folder)) entrypoints.set(folder, { path });
    }
    return entrypoints;
}

export function normalizeDenoPath(root: string, locator: string): string {
    const path = locator.startsWith(FILE_URL_PREFIX) ? fileURLToPath(locator) : locator;
    const local = convertToPosixPath(relative(root, path));
    return local === '' || !isInside(local) ? path : local;
}

export function listFunctionEntrypoints(
    planned: PlannedCheck,
    project: SupabaseProjectFile | undefined,
): FunctionEntrypoint[] {
    const base = getTable(planned.scope.settings, 'supabase').functions_folder;
    const entrypoints = listDefaultEntrypoints(planned);
    if (project?.functions !== undefined) addConfiguredFunctions(planned, project.functions, entrypoints);
    if (entrypoints.size === 0) throw new CheckStop('skipped', `No edge function under ${base}.`);
    return entrypoints.values().toArray();
}

export async function runDenoFunction(
    session: CheckSession,
    planned: PlannedCheck,
    run: { command: readonly string[]; entrypoint: FunctionEntrypoint; target: string },
): Promise<SpawnResult> {
    const folder = posix.dirname(run.entrypoint.path);
    const command = [
        ...run.command,
        ...buildDenoJsonArguments(session.root, folder, run.entrypoint.importMap),
        join(session.root, run.target),
    ];
    return runCheckTool(session, planned, command, { cwd: join(session.root, planned.scope.path) });
}
