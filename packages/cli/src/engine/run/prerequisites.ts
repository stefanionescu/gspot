import { join } from 'node:path';
import { statSync } from 'node:fs';
import { runTool } from '#cli/tools/run.ts';
import { remember } from '#cli/system/cache.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { readConfigurations } from '#cli/manifests/read.ts';
import { getTool, findTool } from '#cli/manifests/tools.ts';
import type { PrerequisiteFailure } from '#cli/types/engine.ts';
import { PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import { GSPOT_PACKAGES } from '#cli/config/repository/projects.ts';
import { findActiveEnvironment } from '#cli/tools/python-environment.ts';
import { readUnlessMissing, listEnclosingFolders } from '#cli/system/paths.ts';
import { NODE_MODULES, PYTHON_ENVIRONMENT_FOLDER } from '#cli/config/system.ts';
import { findNearestPackageJson } from '#cli/repository/projects/dependencies.ts';
import type { Session, ScopeCheck, ToolLookupSession } from '#cli/types/tools.ts';
import { readToolInspection, buildToolAvailability } from '#cli/tools/programs/inspect.ts';
import { DOCKER_TOOL, DOCKER_DAEMON_NOTE, CANCELED_CHECK_NOTE, DOCKER_MISSING_MESSAGE } from '#cli/config/engine.ts';

import {
    ROOT_FOLDER_NAME,
    PROJECT_ENVIRONMENT_MESSAGE,
    PROJECT_DEPENDENCIES_MESSAGE,
} from '#cli/config/tools/programs.ts';

const DOCKER_AVAILABILITY = Symbol('docker availability');

export function findMissingEnvironment(
    session: Pick<Session, 'repository' | 'toolsRoot'>,
    planned: Pick<ScopeCheck, 'check' | 'scope'>,
): PrerequisiteFailure | undefined {
    if (planned.check.needs?.includes('python-environment') !== true) return undefined;
    const scopePath = planned.scope.path;
    const project = scopePath === '' ? PYPROJECT_TOML : `${scopePath}/${PYPROJECT_TOML}`;
    if (session.repository.files.every((file) => file.path !== project)) return undefined;
    if (findActiveEnvironment() !== undefined) return undefined;
    const environment = join(session.toolsRoot, scopePath, PYTHON_ENVIRONMENT_FOLDER);
    return readUnlessMissing(() => statSync(environment))?.isDirectory() === true
        ? undefined
        : { status: 'missing', note: PROJECT_ENVIRONMENT_MESSAGE, missing: 'environment' };
}

/**
Require the installed npm dependencies of the scope before a check whose types or imports come from them. Without
them, every imported type reads as any, and the typed rules report each use. The packages of gspot itself give the
project no types, so a scope that declares only them can run.
*/
export function findMissingDependencies(
    session: Pick<Session, 'repository' | 'toolsRoot'>,
    planned: Pick<ScopeCheck, 'check' | 'scope'>,
): PrerequisiteFailure | undefined {
    if (planned.check.needs?.includes('dependencies') !== true) return undefined;
    const scopePath = planned.scope.path;
    const owner = findNearestPackageJson(session.repository.dependencyFiles, scopePath);
    const names = owner === undefined ? [] : Object.keys(owner.dependencies);
    if (names.every((name) => GSPOT_PACKAGES.includes(name))) return undefined;
    const files = openFiles(session.toolsRoot);
    const isInstalled = listEnclosingFolders(scopePath).some((folder) => {
        const modules = files.readStats(folder === '' ? NODE_MODULES : `${folder}/${NODE_MODULES}`);
        return modules?.isDirectory() === true || modules?.isSymbolicLink() === true;
    });
    return isInstalled
        ? undefined
        : {
              status: 'missing',
              note: PROJECT_DEPENDENCIES_MESSAGE.replace('{folder}', () =>
                  scopePath === '' ? ROOT_FOLDER_NAME : scopePath,
              ),
              missing: 'environment',
          };
}

export async function findMissingDocker(
    session: ToolLookupSession & Pick<Session, 'cache' | 'cancelSignal'>,
    planned: Pick<ScopeCheck, 'check'>,
): Promise<PrerequisiteFailure | undefined> {
    if (planned.check.needs?.includes('docker') !== true) return undefined;
    // The tool configurations of the session hold the pins that the tool project installs.
    const dockerTool =
        findTool(session.toolConfigurations, DOCKER_TOOL) ?? getTool(readConfigurations().values(), DOCKER_TOOL);
    const docker = buildToolAvailability(
        dockerTool,
        await readToolInspection(session, dockerTool, session.root),
        session.toolCache,
    );
    if ('status' in docker) return { status: 'missing', note: DOCKER_MISSING_MESSAGE, missing: 'tool' };
    const result = await remember(session.cache, DOCKER_AVAILABILITY, session.root, () =>
        runTool([docker.path, 'info'], {
            cwd: session.root,
            timeoutSeconds: session.settings.tool_timeout_seconds,
            cancelSignal: session.cancelSignal,
        }),
    );
    if (result.end === 'canceled') return { status: 'canceled', note: CANCELED_CHECK_NOTE };
    return result.code === 0 ? undefined : { status: 'missing', note: DOCKER_DAEMON_NOTE, missing: 'service' };
}
