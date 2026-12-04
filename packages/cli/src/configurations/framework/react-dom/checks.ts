import { posix } from 'node:path';
import { intersects, validRange } from 'semver';
import type { Session } from '#cli/types/tools.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { PACKAGE_JSON } from '#cli/config/parsers/projects.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { listSpecifiers, readLockedVersions } from '#cli/parsers/projects/lockfiles.ts';
import { readPackageJson, listInstalledDependencies } from '#cli/parsers/projects/dependencies.ts';
import { REACT_PACKAGE, REACT_DOM_PACKAGE, REACT_VERSIONS_RULE } from '#cli/config/configurations/framework.ts';

function canRangesMeet(react: string, reactDom: string): boolean {
    const first = validRange(react);
    const second = validRange(reactDom);
    return first === null || second === null || intersects(first, second);
}

function checkReactVersions(session: Session, planned: PlannedCheck): CheckFinding[] {
    const folder = planned.scope.path;
    const packageJsonPath = posix.join(folder, PACKAGE_JSON);
    const manifest = readPackageJson(session.cache, packageJsonPath);
    if (manifest === undefined) return [];
    const specifiers = listSpecifiers(listInstalledDependencies(manifest));
    if ([REACT_PACKAGE, REACT_DOM_PACKAGE].some((name) => !specifiers.has(name))) return [];
    const locked = readLockedVersions(session.cache, folder);
    const versions = locked ?? specifiers;
    const react = versions.get(REACT_PACKAGE) ?? '';
    const reactDom = versions.get(REACT_DOM_PACKAGE) ?? '';
    const isCompatible = locked === undefined ? canRangesMeet(react, reactDom) : react === reactDom;
    if (isCompatible) return [];
    return [
        {
            file: packageJsonPath,
            line: 1,
            rule: REACT_VERSIONS_RULE,
            message: `react ${react} and react-dom ${reactDom} differ, and React stops at run time when they do. Install the same version of both.`,
        },
    ];
}

export const REACT_DOM_CHECKS: Readonly<Record<string, CheckCode>> = {
    'react-dom/react-versions': { check: checkReactVersions },
};
