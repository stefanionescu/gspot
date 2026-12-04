import { join } from 'node:path';
import { existsSync } from 'node:fs';
import cliPackage from '#cli-package' with { type: 'json' };
import { LOCKFILES, PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import type { StartRunner, SetupReference } from '#cli/types/repository.ts';
import { readPackageJson, listInstalledDependencies } from '#cli/parsers/projects/dependencies.ts';
import { detectPackageManager, buildFrozenInstallArguments } from '#cli/repository/projects/package-manager.ts';

import {
    GSPOT_PROGRAM,
    YARN_BERRY_MAJOR,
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
Select the command that adds a package. pnpm refuses a plain add in the folder that holds its workspace file.
*/
export function selectInstallCommand(name: StartRunner['name'], folder: string): string {
    return name === 'pnpm' && existsSync(join(folder, PNPM_WORKSPACE_FILE))
        ? PNPM_WORKSPACE_INSTALL
        : PACKAGE_MANAGER_RUNNERS[name].installCommand;
}

export function buildStartRunner(name: StartRunner['name'], root: string): StartRunner {
    const installCommand = selectInstallCommand(name, root).replace('<package>', () => cliPackage.name);
    const command = buildStartCommand(name).join(' ');
    return { name, command, hasBinFolder: PACKAGE_MANAGER_RUNNERS[name].hasBinFolder, installCommand };
}

export function selectStartRunner(root: string): StartRunner {
    const name = readCliSpecifier(root) === undefined ? 'mise' : detectPackageManager(root, []).name;
    return buildStartRunner(name, root);
}

export function buildSetupReference(): SetupReference[] {
    return Object.entries(PACKAGE_MANAGER_LABELS).map(([key, label]) => {
        const name = key as StartRunner['name'];
        const runner = PACKAGE_MANAGER_RUNNERS[name];
        const start = buildStartCommand(name).join(' ');
        const lockfile = LOCKFILES.find((file) => file.packageManager === name && 'copied' in file)?.file;
        const prerequisites = name === 'mise' ? [MISE_NODE_PIN_COMMAND] : [];
        const add = runner.installCommand.replace('<package>@<version>', () => cliPackage.name);
        const frozen =
            lockfile === undefined
                ? []
                : [
                      name,
                      ...buildFrozenInstallArguments(
                          lockfile as keyof typeof FROZEN_INSTALLS,
                          `${String(YARN_BERRY_MAJOR)}.0.0`,
                      ),
                  ];
        return {
            name,
            label,
            start,
            add,
            prerequisites,
            lines: [...prerequisites, add, `${start} init`],
            lockfile,
            clone: [...(frozen.length === 0 ? [] : [frozen.join(' ')]), `${start} install`, `${start} check`],
        };
    });
}
