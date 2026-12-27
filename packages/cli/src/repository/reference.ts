import semver from 'semver';
import { getRequired } from '#cli/system/tables.ts';
import cliPackage from '#cli-package' with { type: 'json' };
import { buildInstallCommand } from '#cli/repository/projects/runner.ts';
import { LOCKFILES, LOCKFILE_ROWS } from '#cli/config/parsers/projects.ts';
import type { StartRunner, SetupReference } from '#cli/types/repository.ts';

import {
    GSPOT_PROGRAM,
    FROZEN_INSTALLS,
    YARN_BERRY_MAJOR,
    YARN_BERRY_INSTALL,
    YARN_BERRY_VERSION,
    MISE_NODE_PIN_COMMAND,
    PACKAGE_MANAGER_LABELS,
    PACKAGE_MANAGER_RUNNERS,
} from '#cli/config/repository/projects.ts';

export function buildSetupReference(): SetupReference[] {
    return Object.entries(PACKAGE_MANAGER_LABELS).map(([key, label]) => {
        const name = key as StartRunner['name'];
        const runner = PACKAGE_MANAGER_RUNNERS[name];
        const start = [name, ...PACKAGE_MANAGER_RUNNERS[name].execArguments, GSPOT_PROGRAM].join(' ');
        const lockfile = LOCKFILES.find((file) => file.packageManager === name && 'copied' in file)?.file;
        const prerequisites = name === 'mise' ? [MISE_NODE_PIN_COMMAND] : [];
        const add = buildInstallCommand(runner.installCommand, cliPackage.name);
        const frozen: string[] = [];
        if (lockfile !== undefined) {
            const frozenLockfile = lockfile as keyof typeof FROZEN_INSTALLS;
            const { packageManager } = getRequired(LOCKFILE_ROWS, frozenLockfile, 'lockfile');
            const isYarnBerry = frozenLockfile === 'yarn.lock' && semver.major(YARN_BERRY_VERSION) >= YARN_BERRY_MAJOR;
            frozen.push(
                [packageManager, ...(isYarnBerry ? YARN_BERRY_INSTALL : FROZEN_INSTALLS[frozenLockfile])].join(' '),
            );
        }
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
