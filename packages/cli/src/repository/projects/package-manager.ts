import semver from 'semver';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { GspotError } from '#cli/system/errors.ts';
import { NPM_PROGRAM } from '#cli/config/system.ts';
import { getRequired } from '#cli/system/tables.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { PackageJson } from '#cli/types/parsers.ts';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { isGspotPath } from '#cli/repository/files/ownership.ts';
import { packageManagerPinSchema } from '#cli/schemas/repository.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { LOCKFILES, PACKAGE_JSON, LOCKFILE_ROWS } from '#cli/config/parsers/projects.ts';

import {
    FROZEN_INSTALLS,
    PACKAGE_MANAGERS,
    YARN_BERRY_MAJOR,
    YARN_BERRY_INSTALL,
    PACKAGE_MANAGER_HASH_SUFFIX,
} from '#cli/config/repository/projects.ts';
import type {
    PackageManagerPin,
    PackageManagerField,
    PackageManagerCommand,
    WrittenPackageManager,
    ToolPackageManagerName,
} from '#cli/types/repository.ts';

function buildPackageManagerField({ name, version, field, written }: WrittenPackageManager): PackageManagerField {
    const parsed = packageManagerPinSchema.safeParse({ name, version });
    if (!parsed.success)
        throw new GspotError(
            'install',
            `package.json: ${field} is "${written}"; gspot supports ${PACKAGE_MANAGERS.join(', ')} with an exact version, such as pnpm@9.0.0. Change the field.`,
        );
    return { ...parsed.data, written, field };
}

/**
Split a packageManager field into its name and its version without the Corepack hash. A field with a second @ gives no
name.
*/
function parsePackageManagerField(written: string): WrittenPackageManager {
    const [name, requested = '', ...verbatim] = written.split('@');
    const version = requested.split(PACKAGE_MANAGER_HASH_SUFFIX, 1)[0];
    return { name: verbatim.length === 0 ? name : undefined, version, field: 'packageManager', written };
}

function readFirstPackageManager(
    root: string,
    packageJsonPaths: string[],
): PackageManagerField | { name: PackageManagerPin['name']; version?: undefined } {
    for (const path of packageJsonPaths) {
        const packageJson = tryParseFile(() => readPackageJson(root, path));
        const pin = packageJson === undefined ? undefined : findPackageManagerPin(packageJson);
        if (pin !== undefined) return pin;
        const lockfile = LOCKFILES.filter((row) => 'configuration' in row && row.configuration === 'javascript').find(
            ({ file }) => existsSync(join(root, dirname(path), file)),
        );
        const name = lockfile?.packageManager;
        if (name !== undefined) return { name };
    }
    return { name: NPM_PROGRAM, version: undefined };
}

/**
Find the package manager pin of package.json as written: packageManager, else the first devEngines.packageManager
entry. findPackageManagerPin checks the pin for the install, and dependencies/package-manager-pin compares it with the
mise pin.
*/
export function findWrittenPackageManager(packageJson: PackageJson): WrittenPackageManager | undefined {
    if (packageJson.packageManager !== undefined) return parsePackageManagerField(packageJson.packageManager);
    const engines = packageJson.devEngines?.packageManager;
    const engine = Array.isArray(engines) ? engines[0] : engines;
    return engine?.name === undefined
        ? undefined
        : {
              name: engine.name,
              version: engine.version,
              field: 'devEngines.packageManager',
              written: engine.version ?? engine.name,
          };
}

export function findPackageManagerPin(packageJson: PackageJson): PackageManagerField | undefined {
    const written = findWrittenPackageManager(packageJson);
    return written === undefined ? undefined : buildPackageManagerField(written);
}

export function detectPackageManager(root: string, trackedPaths: string[]): PackageManagerPin {
    const packageJsonPaths = [
        PACKAGE_JSON,
        ...trackedPaths
            .filter((path) => path.endsWith(`/${PACKAGE_JSON}`) && !isGspotPath(path))
            .toSorted((left, right) => compareText(left, right)),
    ];
    const selected = readFirstPackageManager(root, packageJsonPaths);
    if (selected.version !== undefined) {
        const { name, version, written, field } = selected;
        if (semver.valid(version) === null)
            throw new GspotError(
                'install',
                `The tool project needs an exact ${name} version, such as ${name}@1.2.3; package.json declares "${written}" in ${field}. Write an exact version there.`,
            );
        return { name, version };
    }
    return { name: selected.name };
}

/**
Select the package manager of the tool project. Yarn gives npm.
*/
export function selectToolPackageManager(name: PackageManagerPin['name']): ToolPackageManagerName {
    return name === 'yarn' ? NPM_PROGRAM : name;
}

export function buildPackageManagerCommand(
    packageManager: PackageManagerCommand,
    commandArguments: readonly string[],
    node: string,
): string[] {
    const command = [packageManager.name, ...commandArguments];
    return packageManager.version === undefined
        ? command
        : ['mise', 'exec', node, `${packageManager.name}@${packageManager.version}`, '--', ...command];
}

export function buildFrozenInstallArguments(
    lockfile: keyof typeof FROZEN_INSTALLS,
    version: string | undefined,
): readonly string[] {
    const isYarnBerry = lockfile === 'yarn.lock' && version !== undefined && semver.major(version) >= YARN_BERRY_MAJOR;
    return isYarnBerry ? YARN_BERRY_INSTALL : FROZEN_INSTALLS[lockfile];
}

export function buildFrozenInstallCommand(
    lockfile: keyof typeof FROZEN_INSTALLS,
    version: string | undefined,
): string[] {
    const { packageManager } = getRequired(LOCKFILE_ROWS, lockfile, 'lockfile');
    return [packageManager, ...buildFrozenInstallArguments(lockfile, version)];
}
