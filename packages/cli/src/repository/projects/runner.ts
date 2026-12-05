import { join } from 'node:path';
import { existsSync } from 'node:fs';
import cliPackage from '#cli-package' with { type: 'json' };
import type { StartRunner } from '#cli/types/repository.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { detectPackageManager } from '#cli/repository/projects/package-manager.ts';
import { readPackageJson, listInstalledDependencies } from '#cli/parsers/projects/dependencies.ts';

import {
    GSPOT_PROGRAM,
    PNPM_WORKSPACE_FILE,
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
