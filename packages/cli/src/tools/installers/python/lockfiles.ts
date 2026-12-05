import { isDeepStrictEqual } from 'node:util';
import { GSPOT_PATHS } from '#cli/config/manifests.ts';
import { compareText } from '#cli/system/text/order.ts';
import type { UvLockfile } from '#cli/types/parsers.ts';
import { normalizePythonName } from '#cli/parsers/projects/dependencies.ts';
import type { PythonToolProject, PythonIndexSettings } from '#cli/types/tools.ts';
import { parseUvLockfile, listPythonPackageAddresses } from '#cli/parsers/projects/tool-lockfiles.ts';

import {
    PYTHON_PACKAGE_ORIGINS,
    REQUIREMENT_PACKAGE_NAME,
    PYTHON_DEFAULT_INDEX_ORIGIN,
} from '#cli/config/tools/installers.ts';

function parseExactRequirements(lockedPackage: UvLockfile['package'][number]): string[] | undefined {
    const requirements = lockedPackage.metadata?.['requires-dist'] ?? [];
    const pins: string[] = [];
    for (const { name, specifier } of requirements) {
        if (specifier === undefined) return undefined;
        pins.push(`${normalizePythonName(name)}${specifier}`);
    }
    return pins;
}

function isEveryAddressAllowed(lockfile: UvLockfile, indexes: PythonIndexSettings['settings']): boolean {
    const configured = [
        ...(indexes.index ?? []).map((index) => index.url),
        ...(indexes['index-url'] === undefined ? [] : [indexes['index-url']]),
        ...(indexes['extra-index-url'] ?? []),
        ...(indexes['find-links'] ?? []),
    ];
    const hasDefaultIndexOverride =
        indexes['index-url'] !== undefined || indexes.index?.some((index) => index.default === true) === true;
    const origins = new Set(
        [...PYTHON_PACKAGE_ORIGINS, ...(hasDefaultIndexOverride ? [] : [PYTHON_DEFAULT_INDEX_ORIGIN]), ...configured]
            .filter((url) => URL.canParse(url))
            .map((url) => new URL(url).origin),
    );
    return listPythonPackageAddresses(lockfile).every((address) =>
        URL.canParse(address) ? origins.has(new URL(address).origin) : configured.includes(address),
    );
}

/**
Tell whether the uv tool lockfile locks the tool project: its Python requirement, and each of its requirements at the
exact version that the project pins.
*/
export function hasLockedPythonPins(project: PythonToolProject, lockfile: string): boolean {
    const saved = parseUvLockfile(GSPOT_PATHS.uvLockfile, lockfile);
    const projectPackage = saved?.package.find(
        (lockedPackage) => lockedPackage.name === project.name && lockedPackage.source?.virtual === '.',
    );
    if (projectPackage === undefined || saved?.['requires-python'] !== project['requires-python']) return false;
    const pins = parseExactRequirements(projectPackage);
    if (pins === undefined) return false;
    const expected = project.dependencies
        .map((value) => value.replace(REQUIREMENT_PACKAGE_NAME, (name) => normalizePythonName(name)))
        .toSorted((left, right) => compareText(left, right));
    return isDeepStrictEqual(
        pins.toSorted((left, right) => compareText(left, right)),
        expected,
    );
}

/**
Tell whether uv resolved the tool lockfile under the release age of the install, and whether each of its packages comes
from an index or a file host that the uv settings allow.
*/
export function hasAllowedPythonOrigins(
    lockfile: string,
    indexes: PythonIndexSettings['settings'],
    minimumReleaseAge: number,
): boolean {
    const saved = parseUvLockfile(GSPOT_PATHS.uvLockfile, lockfile);
    if (saved === undefined || saved.options?.['exclude-newer-span'] !== `P${String(minimumReleaseAge)}D`) return false;
    return isEveryAddressAllowed(saved, indexes);
}
