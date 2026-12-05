import { posix } from 'node:path';
import { realpathSync } from 'node:fs';
import { escapeRegExp } from '#cli/system/patterns.ts';
import { convertToPosixPath } from '#cli/system/paths.ts';
import { COPIES_FOLDER } from '#cli/config/repository/git.ts';
import { selectCheckCommand } from '#cli/engine/plan/coverage.ts';
import { listOwnTestScopes } from '#cli/engine/plan/test-scopes.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import type { ShippedPlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckResult, CheckSession, CheckRunOptions } from '#cli/types/engine/run.ts';

/**
Leave the nested scopes that run Jest on their own out of this run, so that their tests run once, and leave the check
copies out of the root scope. A test path pattern leaves `testPathIgnorePatterns` of the project in place, which the
flag of that name replaces. Jest 30 matches it against the path from `rootDir`, and an older Jest against the absolute
path. With the nested tests gone, the scope may hold none. A push check runs inside a copy, where every absolute path
holds the copies folder, so the copies pattern starts at the root.
*/
async function runJest(
    session: CheckSession,
    planned: ShippedPlannedCheck,
    options: CheckRunOptions,
): Promise<CheckResult> {
    const nested = listOwnTestScopes(session, planned);
    const isRoot = planned.scope.path === '';
    if (nested.length === 0 && !isRoot) return runCommandCheck(session, planned, options);
    const paths = nested.map((path) => escapeRegExp(posix.relative(planned.scope.path, path)));
    const root = escapeRegExp(convertToPosixPath(realpathSync(session.root)));
    const lookaheads = [
        ...(nested.length === 0 ? [] : [`(?!(?:.*/)?(?:${paths.join('|')})/)`]),
        ...(isRoot ? [`(?!(?:${root}/)?${escapeRegExp(COPIES_FOLDER)}/)`] : []),
    ];
    const command = [
        ...(selectCheckCommand(planned, options.command) as string[]),
        ...(nested.length === 0 ? [] : ['--passWithNoTests']),
        `^${lookaheads.join('')}`,
    ];
    return runCommandCheck(session, planned, { ...options, command });
}

export const JEST_CHECKS: Readonly<Record<string, CheckCode>> = {
    'jest/tests': { run: runJest },
};
