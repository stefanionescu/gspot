import { realpathSync } from 'node:fs';
import { join, posix } from 'node:path';
import { convertToPosixPath } from '#cli/system/paths.ts';
import { EXCLUDE_FLAG } from '#cli/config/configurations/shared.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import { COPIES_EXCLUDE_GLOB, COVERAGE_ALL_OFF_FLAG } from '#cli/config/configurations/testing.ts';
import type { CheckCode, CheckResult, CheckSession, CheckRunOptions, ShippedPlannedCheck } from '#cli/types/engine.ts';

/**
Leave the check copies out of this run, and the nested scopes that run Vitest on their own, so that their tests run
once. A project of a root `test.projects` reads only an absolute pattern, and Vitest 2 only a relative one. Vitest 3
counts their files as uncovered unless `coverage.all` is off, and `--coverage.exclude` drops its default excludes.
*/
async function checkVitest(
    session: CheckSession,
    planned: ShippedPlannedCheck,
    options: CheckRunOptions,
): Promise<CheckResult> {
    if (planned.command === undefined) throw new Error(`${planned.check.id} has check code but no command.`);
    const nested = planned.children;
    const root = realpathSync(session.root);
    const excludes = nested.flatMap((path) => {
        const absolutePath = join(root, path);
        return [
            EXCLUDE_FLAG,
            `${posix.relative(planned.scope.path, path)}/**`,
            EXCLUDE_FLAG,
            `${convertToPosixPath(absolutePath)}/**`,
        ];
    });
    const command = [
        ...planned.command,
        EXCLUDE_FLAG,
        COPIES_EXCLUDE_GLOB,
        ...excludes,
        ...(nested.length === 0 ? [] : [COVERAGE_ALL_OFF_FLAG]),
    ];
    return runCommandCheck(session, planned, { ...options, command });
}

export const VITEST_CHECKS: Readonly<Record<string, CheckCode>> = {
    'vitest/tests': { run: checkVitest },
};
