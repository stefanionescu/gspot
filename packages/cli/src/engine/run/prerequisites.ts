import { runTool } from '#cli/tools/run.ts';
import { remember } from '#cli/system/cache.ts';
import { NODE_MODULES } from '#cli/config/system.ts';
import { joinScope } from '#cli/repository/scopes.ts';
import { openFiles } from '#cli/system/files/open.ts';
import { getSessionTool } from '#cli/manifests/read.ts';
import { listEnclosingFolders } from '#cli/system/paths.ts';
import { findToolPath } from '#cli/tools/programs/inspect.ts';
import { PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import { GSPOT_PACKAGES } from '#cli/config/repository/projects.ts';
import type { PrerequisiteFailure } from '#cli/types/engine/run.ts';
import type { Session, ScopeCheck, ToolLookupSession } from '#cli/types/tools.ts';
import { listProjectDependencyNames } from '#cli/repository/projects/dependencies.ts';
import { findActiveEnvironment, findProjectEnvironment } from '#cli/tools/python-environment.ts';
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
    const project = joinScope(scopePath, PYPROJECT_TOML);
    if (session.repository.files.every((file) => file.path !== project)) return undefined;
    return (findActiveEnvironment() ?? findProjectEnvironment(session.toolsRoot, scopePath)) === undefined
        ? { status: 'missing', note: PROJECT_ENVIRONMENT_MESSAGE }
        : undefined;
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
    const names = listProjectDependencyNames(session.repository.dependencyFiles, scopePath);
    if (names.every((name) => (GSPOT_PACKAGES as readonly string[]).includes(name))) return undefined;
    const files = openFiles(session.toolsRoot);
    const isInstalled = listEnclosingFolders(scopePath).some((folder) => {
        const modules = files.findStats(joinScope(folder, NODE_MODULES));
        return modules?.isDirectory() === true || modules?.isSymbolicLink() === true;
    });
    const folder = scopePath === '' ? ROOT_FOLDER_NAME : scopePath;
    return isInstalled
        ? undefined
        : { status: 'missing', note: PROJECT_DEPENDENCIES_MESSAGE.replace('{folder}', () => folder) };
}

export async function findMissingDocker(
    session: ToolLookupSession & Pick<Session, 'cache' | 'cancelSignal'>,
    planned: Pick<ScopeCheck, 'check'>,
): Promise<PrerequisiteFailure | undefined> {
    if (planned.check.needs?.includes('docker') !== true) return undefined;
    const docker = await findToolPath(session, getSessionTool(session, DOCKER_TOOL), session.root);
    if ('status' in docker) return { status: 'missing', note: DOCKER_MISSING_MESSAGE };
    const result = await remember(session.cache, DOCKER_AVAILABILITY, session.root, () =>
        runTool([docker.path, 'info'], {
            cwd: session.root,
            timeoutSeconds: session.settings.tool_timeout_seconds,
            cancelSignal: session.cancelSignal,
        }),
    );
    if (result.end === 'canceled') return { status: 'canceled', note: CANCELED_CHECK_NOTE };
    return result.code === 0 ? undefined : { status: 'missing', note: DOCKER_DAEMON_NOTE };
}
