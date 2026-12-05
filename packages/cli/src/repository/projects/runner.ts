import { join } from 'node:path';
import { existsSync } from 'node:fs';
import cliPackage from '#cli-package' with { type: 'json' };
import { LOCKFILES, PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import type { StartRunner, SetupReference } from '#cli/types/repository.ts';
import { readPackageJson, listInstalledDependencies } from '#cli/parsers/projects/dependencies.ts';
import { detectPackageManager, buildFrozenInstallCommand } from '#cli/repository/projects/package-manager.ts';

import {
    GSPOT_PROGRAM,
    YARN_BERRY_VERSION,
    PNPM_WORKSPACE_FILE,
    type FROZEN_INSTALLS,
    MISE_NODE_PIN_COMMAND,
    PACKAGE_MANAGER_LABELS,
    PNPM_WORKSPACE_INSTALL,
    PACKAGE_MANAGER_RUNNERS,
} from '#cli/config/repository/projects.ts';

export function buildStartCommand(name: StartRunner['name']): string[] {
    return [name, ...PACKAGE_MANAGER_RUNNERS[name].execArguments, GSPOT_PROGRAM];
}

export function readCliSpecifier(root: string): string | undefined {
    const manifest = readPackageJson(root, PACKAGE_JSON);
    return manifest === undefined ? undefined : listInstalledDependencies(manifest)[cliPackage.name];
}

/**
Select the template of the command that adds a package. pnpm refuses a plain add in the folder that holds its workspace
file.
*/
export function selectInstallCommand(name: StartRunner['name'], folder: string): string {
    return name === 'pnpm' && existsSync(join(folder, PNPM_WORKSPACE_FILE))
        ? PNPM_WORKSPACE_INSTALL
        : PACKAGE_MANAGER_RUNNERS[name].installCommand;
}

/**
Fill the template of an add command with a package, at an exact version when one is given.
*/
export function buildInstallCommand(template: string, name: string, version?: string): string {
    const specifier = version === undefined ? name : `${name}@${version}`;
    return template.replace('<package>@<version>', () => specifier);
}

export function buildStartRunner(name: StartRunner['name'], root: string): StartRunner {
    const installCommand = selectInstallCommand(name, root);
    const command = buildStartCommand(name).join(' ');
    return { name, command, hasBinFolder: PACKAGE_MANAGER_RUNNERS[name].hasBinFolder, installCommand };
}

/**
Select the runner that starts gspot. The pin sits in the root package.json, so only the package manager of the root
package counts, and a lockfile of a nested package does not.
*/
export function selectStartRunner(root: string, trackedPaths: string[]): StartRunner {
    const name = readCliSpecifier(root) === undefined ? 'mise' : detectPackageManager(root, trackedPaths, []).name;
    return buildStartRunner(name, root);
}

export function buildSetupReference(): SetupReference[] {
    return Object.entries(PACKAGE_MANAGER_LABELS).map(([key, label]) => {
        const name = key as StartRunner['name'];
        const runner = PACKAGE_MANAGER_RUNNERS[name];
        const start = buildStartCommand(name).join(' ');
        const lockfile = LOCKFILES.find((file) => file.packageManager === name && 'copied' in file)?.file;
        const prerequisites = name === 'mise' ? [MISE_NODE_PIN_COMMAND] : [];
        const add = buildInstallCommand(runner.installCommand, cliPackage.name);
        const frozen =
            lockfile === undefined
                ? []
                : [buildFrozenInstallCommand(lockfile as keyof typeof FROZEN_INSTALLS, YARN_BERRY_VERSION).join(' ')];
        return {
            name,
            label,
            start,
            add,
            prerequisites,
            lines: [...prerequisites, add, `${start} init`],
            lockfile,
            clone: [...frozen, `${start} install`, `${start} check`],
        };
    });
}
