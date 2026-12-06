import type { Session } from '#cli/types/tools.ts';
import { PYPROJECT_TOML } from '#cli/config/parsers/projects.ts';
import { readPyproject } from '#cli/parsers/projects/pyproject.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { selectCommandFolder } from '#cli/engine/run/tool-runs/launch.ts';
import { decodeCachedText, readOptionalBytes } from '#cli/system/files/reads.ts';
import type { CheckCode, CheckResult, PlannedCheck, CheckSession, CheckRunOptions } from '#cli/types/engine.ts';

import {
    COVERAGE_RC_FILE,
    COVERAGE_INI_FILES,
    COVERAGE_CONFIG_FLAG,
    COVERAGE_INI_SECTION,
    PARAMETRIZED_TEST_PATH,
    PYTEST_FOLDER_ARGUMENT,
} from '#cli/config/configurations/testing.ts';

/**
Find the text of a file of the scope folder, or nothing when the file is missing.
*/
function findScopeText(session: Session, scopePath: string, name: string): string | undefined {
    const path = scopePath === '' ? name : `${scopePath}/${name}`;
    const bytes = readOptionalBytes(session.cache, path, path);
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
    if (findScopeText(session, scopePath, COVERAGE_RC_FILE) !== undefined) return true;
    if (hasPyprojectCoverage(session, scopePath)) return true;
    return COVERAGE_INI_FILES.some((name) => COVERAGE_INI_SECTION.test(findScopeText(session, scopePath, name) ?? ''));
}

async function checkPytestTests(
    session: CheckSession,
    planned: PlannedCheck,
    options: CheckRunOptions,
): Promise<CheckResult> {
    if (planned.command === undefined) throw new Error(`${planned.check.id} has check code but no command.`);
    const command = hasProjectCoverage(session, planned.scope.path)
        ? planned.command.filter((argument) => !argument.startsWith(COVERAGE_CONFIG_FLAG))
        : planned.command;
    // With no test path, pytest collects its folder by the absolute path, and refuses a [ there as a test parameter. A
    // test path also makes pytest skip its testpaths setting, so only such a folder gets one.
    const isParametrized = PARAMETRIZED_TEST_PATH.test(selectCommandFolder(session.cache, session.root, planned));
    return runCommandCheck(session, planned, {
        ...options,
        command: isParametrized ? [...command, PYTEST_FOLDER_ARGUMENT] : command,
    });
}

export const PYTEST_CHECKS: Readonly<Record<string, CheckCode>> = {
    'pytest/tests': { run: checkPytestTests },
};
