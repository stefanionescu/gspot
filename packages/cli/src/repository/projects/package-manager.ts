import semver from 'semver';
import { GspotError } from '#cli/system/errors.ts';
import { NPM_PROGRAM } from '#cli/config/system.ts';
import type { PackageJson } from '#cli/types/parsers.ts';
import { tryParseFile } from '#cli/parsers/validation.ts';
import { compareScopeDepth } from '#cli/repository/scopes.ts';
import { listSourcePaths } from '#cli/repository/files/selection.ts';
import { packageManagerPinSchema } from '#cli/schemas/repository.ts';
import { readPackageJson } from '#cli/parsers/projects/dependencies.ts';
import { LOCKFILES, PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import { PACKAGE_MANAGERS, PACKAGE_MANAGER_HASH_SUFFIX } from '#cli/config/repository/projects.ts';

import type {
    TrackedFile,
    PackageManagerPin,
    PackageManagerField,
    WrittenPackageManager,
} from '#cli/types/repository.ts';

/**
Split a packageManager field into its name and its version without the Corepack hash. A field with a second @ gives no
name.
*/
function parsePackageManagerField(written: string): WrittenPackageManager {
    const [name, requested = '', ...verbatim] = written.split('@');
    const version = requested.split(PACKAGE_MANAGER_HASH_SUFFIX, 1)[0];
    return { name: verbatim.length === 0 ? name : undefined, version, field: 'packageManager', written };
}

/**
Read the package manager of the first package that names one, nearest the root first: the root, then the folder of each
source package.json among files. A package names one with the pin of its package.json, else with a lockfile beside it
that Git tracks, so every clone reads the same package manager.
*/
function readFirstPackageManager(
    root: string,
    trackedPaths: string[],
    files: TrackedFile[],
): PackageManagerField | { name: PackageManagerPin['name']; version?: undefined } {
    const tracked = new Set(trackedPaths);
    const packageFolders = listSourcePaths(files, [PACKAGE_JSON]).map((path) => {
        const slash = path.lastIndexOf('/');
        return slash === -1 ? '' : path.slice(0, slash);
    });
    const folders = new Set(['', ...packageFolders.toSorted(compareScopeDepth)]);
    for (const folder of folders) {
        const packageJson = tryParseFile(() =>
            readPackageJson(root, folder === '' ? PACKAGE_JSON : `${folder}/${PACKAGE_JSON}`),
        );
        const written = packageJson === undefined ? undefined : findWrittenPackageManager(packageJson);
        const pin = written === undefined ? undefined : buildPackageManagerField(written);
        if (pin !== undefined) return pin;
        const lockfile = LOCKFILES.filter((row) => 'configuration' in row && row.configuration === 'javascript').find(
            ({ file }) => tracked.has(folder === '' ? file : `${folder}/${file}`),
        );
        if (lockfile !== undefined) return { name: lockfile.packageManager };
    }
    return { name: NPM_PROGRAM, version: undefined };
}

export function buildPackageManagerField({
    name,
    version,
    field,
    written,
}: WrittenPackageManager): PackageManagerField {
    const parsed = packageManagerPinSchema.safeParse({ name, version });
    if (!parsed.success)
        throw new GspotError(
            'install',
            `package.json: ${field} is "${written}"; gspot supports ${PACKAGE_MANAGERS.join(', ')}. Change the field to one of them, such as pnpm@9.0.0.`,
        );
    return { ...parsed.data, written, field };
}

/**
Find the package manager pin of package.json as written: packageManager, else the first devEngines.packageManager
entry. buildPackageManagerField checks the pin for the install, and dependencies/package-manager-pin compares it with
the mise pin.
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

/**
Pass no files for a decision about the root package alone, such as the runner that starts gspot.
*/
export function detectPackageManager(root: string, trackedPaths: string[], files: TrackedFile[]): PackageManagerPin {
    const selected = readFirstPackageManager(root, trackedPaths, files);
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
