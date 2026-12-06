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

export function buildInstallCommand(template: string, name: string, version?: string): string {
    const specifier = version === undefined ? name : `${name}@${version}`;
    return template.replace('<package>@<version>', () => specifier);
}

export function buildStartRunner(name: StartRunner['name'], root: string): StartRunner {
    // pnpm refuses a plain add in the folder that holds its workspace file.
    const installCommand =
        name === 'pnpm' && existsSync(join(root, PNPM_WORKSPACE_FILE))
            ? PNPM_WORKSPACE_INSTALL
            : PACKAGE_MANAGER_RUNNERS[name].installCommand;
    const command = [name, ...PACKAGE_MANAGER_RUNNERS[name].execArguments, GSPOT_PROGRAM].join(' ');
    return { name, command, hasBinFolder: PACKAGE_MANAGER_RUNNERS[name].hasBinFolder, installCommand };
}

/**
Select the package manager that starts gspot in the user's repository. The gspot pin sits in the root package.json, so
only the package manager of the root package counts.
*/
export function selectStartRunner(root: string, trackedPaths: string[]): StartRunner {
    const manifest = readPackageJson(root, PACKAGE_JSON);
    const specifier = manifest === undefined ? undefined : listInstalledDependencies(manifest)[cliPackage.name];
    const name = specifier === undefined ? 'mise' : detectPackageManager(root, trackedPaths, []).name;
    return buildStartRunner(name, root);
}
