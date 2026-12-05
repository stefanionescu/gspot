import { realpathSync } from 'node:fs';
import { join, posix } from 'node:path';
import { convertToPosixPath } from '#cli/system/paths.ts';
import { COPIES_FOLDER } from '#cli/config/repository/git.ts';
import { selectCheckCommand } from '#cli/engine/plan/coverage.ts';
import { EXCLUDE_FLAG } from '#cli/config/configurations/shared.ts';
import { listOwnTestScopes } from '#cli/engine/plan/test-scopes.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import type { ShippedPlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckResult, CheckSession, CheckRunOptions } from '#cli/types/engine/run.ts';

/**
Leave the check copies out of this run, and the nested scopes that run Vitest on their own, so that their tests run
once. A project of a root `test.projects` reads only an absolute pattern, and Vitest 2 only a relative one. Vitest 3
counts their files as uncovered unless `coverage.all` is off, and `--coverage.exclude` drops its default excludes.
*/
async function runVitest(
    session: CheckSession,
    planned: ShippedPlannedCheck,
    options: CheckRunOptions,
): Promise<CheckResult> {
    const nested = listOwnTestScopes(session, planned);
    const root = realpathSync(session.root);
    const excludes = nested.flatMap((path) => [
        EXCLUDE_FLAG,
        `${posix.relative(planned.scope.path, path)}/**`,
        EXCLUDE_FLAG,
        `${convertToPosixPath(join(root, path))}/**`,
    ]);
    const command = [
        ...(selectCheckCommand(planned, options.command) as string[]),
        EXCLUDE_FLAG,
        `**/${COPIES_FOLDER}/**`,
        ...excludes,
        ...(nested.length === 0 ? [] : ['--coverage.all=false']),
    ];
    return runCommandCheck(session, planned, { ...options, command });
}

export const VITEST_CHECKS: Readonly<Record<string, CheckCode>> = {
    'vitest/tests': { run: runVitest },
};
