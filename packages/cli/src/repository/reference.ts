import cliPackage from '#cli-package' with { type: 'json' };
import { LOCKFILES } from '#cli/config/parsers/projects.ts';
import type { StartRunner, SetupReference } from '#cli/types/repository.ts';
import { buildFrozenInstallCommand } from '#cli/repository/projects/package-manager.ts';
import { buildStartCommand, buildInstallCommand } from '#cli/repository/projects/runner.ts';

import {
    YARN_BERRY_VERSION,
    type FROZEN_INSTALLS,
    MISE_NODE_PIN_COMMAND,
    PACKAGE_MANAGER_LABELS,
    PACKAGE_MANAGER_RUNNERS,
} from '#cli/config/repository/projects.ts';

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
