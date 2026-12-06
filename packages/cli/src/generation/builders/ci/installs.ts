import semver from 'semver';
import { getUvPin } from '#cli/tools/pins.ts';
import { getRequired } from '#cli/system/maps.ts';
import type { Session } from '#cli/types/tools.ts';
import { UNQUOTED_ARGUMENT } from '#cli/config/system.ts';
import { findEnclosingFolder } from '#cli/system/paths.ts';
import type { FrozenLockfile } from '#cli/types/generation.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { PACKAGE_JSON, LOCKFILE_ROWS } from '#cli/config/parsers/projects.ts';
import { listWorkspaceMembers } from '#cli/repository/projects/workspaces.ts';
import type { PackageManagerPin, PackageManagerCommand } from '#cli/types/repository.ts';
import { buildPackageManagerField, findWrittenPackageManager } from '#cli/repository/projects/package-manager.ts';

import {
    FROZEN_INSTALLS,
    YARN_BERRY_MAJOR,
    YARN_BERRY_INSTALL,
    PACKAGE_MANAGER_RUNNERS,
} from '#cli/config/repository/projects.ts';

function readProjectPackageManager(
    session: Session,
    scopePath: string,
    name: PackageManagerPin['name'],
): PackageManagerPin {
    const packageJson = readPackageJson(session.root, scopePath === '' ? PACKAGE_JSON : `${scopePath}/${PACKAGE_JSON}`);
    const writtenPackageManager = packageJson === undefined ? undefined : findWrittenPackageManager(packageJson);
    const written = writtenPackageManager === undefined ? undefined : buildPackageManagerField(writtenPackageManager);
    return [written, session.packageManager].find((each) => each?.name === name) ?? { name };
}

/**
List the tracked lockfiles of each scope, with the package manager of each JavaScript lockfile, and the CI setup
commands of the configurations of the scope.
*/
function listScopeInstalls(session: Session) {
    const tracked = new Set(session.repository.files.map((file) => file.path));
    return session.scopes.map(({ path: scopePath, configurations }) => ({
        scopePath,
        setup: configurations.flatMap((configuration) => configuration.ci_setup),
        installs: (Object.keys(FROZEN_INSTALLS) as FrozenLockfile[])
            .filter((lockfile) => tracked.has(scopePath === '' ? lockfile : `${scopePath}/${lockfile}`))
            .map((lockfile) => {
                const row = getRequired(LOCKFILE_ROWS, lockfile, 'lockfile');
                const packageManager =
                    'configuration' in row && row.configuration === 'javascript'
                        ? readProjectPackageManager(session, scopePath, row.packageManager)
                        : undefined;
                return { lockfile, packageManager };
            }),
    }));
}

/**
Write the line that runs a package manager in a scope: through mise exec with the pinned package manager when the pin
has a version, and in the folder of the scope when the scope is not the root.
*/
function formatPackageManagerLine(
    packageManager: PackageManagerCommand,
    commandArguments: readonly string[],
    { scopePath, node }: { scopePath: string; node: string },
): string {
    const packageManagerCommand = [packageManager.name, ...commandArguments];
    const command =
        packageManager.version === undefined
            ? packageManagerCommand
            : [
                  'mise',
                  'exec',
                  node,
                  `${packageManager.name}@${packageManager.version}`,
                  '--',
                  ...packageManagerCommand,
              ];
    const line = command
        .map((argument) => (UNQUOTED_ARGUMENT.test(argument) ? argument : `'${argument.replaceAll("'", "'\"'\"'")}'`))
        .join(' ');
    if (scopePath === '') return line;
    const quotedScope = UNQUOTED_ARGUMENT.test(scopePath) ? scopePath : `'${scopePath.replaceAll("'", "'\"'\"'")}'`;
    return `(cd ${quotedScope} && ${line})`;
}

/**
List the commands that install the locked dependencies of each scope, then the CI setup commands of its configurations.
A setup command runs with the package manager of the JavaScript install that covers its scope, so that it finds the
installed packages. That install comes from a JavaScript lockfile of the scope, or else of the nearest enclosing scope
with one, when the workspace there lists the scope.

@param node the Node.js tool of the workflow, which mise runs a pinned package manager with.
*/
export function listProjectInstallLines(session: Session, node: string): string[] {
    const scopes = listScopeInstalls(session);
    const packageManagers = new Map(
        scopes.flatMap(({ scopePath, installs }) => {
            const found = installs.map(({ packageManager }) => packageManager).find((each) => each !== undefined);
            return found === undefined ? [] : [[scopePath, found] as const];
        }),
    );
    const lockfileScopes = new Set(packageManagers.keys());
    return scopes.flatMap(({ scopePath, setup, installs }) => {
        const lockfileScope = setup.length === 0 ? undefined : findEnclosingFolder(scopePath, lockfileScopes);
        const covering =
            lockfileScope === scopePath ||
            (lockfileScope !== undefined && listWorkspaceMembers(session.cache, lockfileScope).includes(scopePath))
                ? packageManagers.get(lockfileScope)
                : undefined;
        const installLines = installs.map(({ lockfile, packageManager = getUvPin() }) => {
            const isYarnBerry =
                lockfile === 'yarn.lock' &&
                packageManager.version !== undefined &&
                semver.major(packageManager.version) >= YARN_BERRY_MAJOR;
            const commandArguments = isYarnBerry ? YARN_BERRY_INSTALL : FROZEN_INSTALLS[lockfile];
            return formatPackageManagerLine(packageManager, commandArguments, { scopePath, node });
        });
        if (covering === undefined) return installLines;
        const { execArguments } = PACKAGE_MANAGER_RUNNERS[covering.name];
        const setupLines = setup.map((command) =>
            formatPackageManagerLine(covering, [...execArguments, ...command], { scopePath, node }),
        );
        return [...installLines, ...setupLines];
    });
}
