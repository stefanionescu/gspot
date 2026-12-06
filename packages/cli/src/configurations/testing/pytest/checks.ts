import type { Session } from '#cli/types/tools.ts';
import { PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import { selectCheckCommand } from '#cli/engine/plan/coverage.ts';
import { readPyproject } from '#cli/parsers/projects/pyproject.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { findBytes, decodeCachedText } from '#cli/system/files/reads.ts';
import { COVERAGE_INI_SECTION } from '#cli/config/configurations/testing.ts';
import type { CheckCode, CheckResult, PlannedCheck, CheckSession, CheckRunOptions } from '#cli/types/engine.ts';

/**
Find the text of a file of the scope folder, or nothing when the file is missing.
*/
function findScopeText(session: Session, scopePath: string, name: string): string | undefined {
    const path = scopePath === '' ? name : `${scopePath}/${name}`;
    const bytes = findBytes(session.cache, path, path);
    return bytes === undefined ? undefined : decodeCachedText(session.cache, bytes, path);
}

function hasPyprojectCoverage(session: Session, scopePath: string): boolean {
    const project = readPyproject(session.cache, scopePath === '' ? PYPROJECT_TOML : `${scopePath}/${PYPROJECT_TOML}`);
    const tool = project?.['tool'];
    return (
        typeof tool === 'object' &&
        tool !== null &&
        !Array.isArray(tool) &&
        !(tool instanceof Date) &&
        Object.hasOwn(tool, 'coverage')
    );
}

function hasProjectCoverage(session: Session, scopePath: string): boolean {
    if (findScopeText(session, scopePath, '.coveragerc') !== undefined) return true;
    if (hasPyprojectCoverage(session, scopePath)) return true;
    return ['setup.cfg', 'tox.ini'].some((name) =>
        COVERAGE_INI_SECTION.test(findScopeText(session, scopePath, name) ?? ''),
    );
}

async function checkPytestTests(
    session: CheckSession,
    planned: PlannedCheck,
    options: Pick<CheckRunOptions, 'verbose' | 'command'>,
): Promise<CheckResult> {
    if (options.command !== undefined || !hasProjectCoverage(session, planned.scope.path))
        return runCommandCheck(session, planned, options);
    const command = (selectCheckCommand(planned, options.command) as string[]).filter(
        (argument) => !argument.startsWith('--cov-config='),
    );
    return runCommandCheck(session, planned, { ...options, command });
}

export const PYTEST_CHECKS: Readonly<Record<string, CheckCode>> = {
    'pytest/tests': { run: checkPytestTests },
};
