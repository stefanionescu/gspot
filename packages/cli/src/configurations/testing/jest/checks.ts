import { realpathSync } from 'node:fs';
import { sep, posix } from 'node:path';
import { COPIES_FOLDER } from '#cli/config/repository/git.ts';
import { REGEXP_SYNTAX_CHARACTERS } from '#cli/config/system.ts';
import { runCommandCheck } from '#cli/engine/run/tool-runs/check.ts';
import type { CheckCode, CheckResult, CheckSession, CheckRunOptions, ShippedPlannedCheck } from '#cli/types/engine.ts';

/**
Leave the nested scopes that run Jest on their own out of this run, so that their tests run once, and leave the check
copies out of the root scope. A test path pattern leaves `testPathIgnorePatterns` of the project in place, which the
flag of that name replaces. Jest 30 matches it against the path from `rootDir`, and an older Jest against the absolute
path. With the nested tests gone, the scope may hold none. A push check runs inside a copy, where every absolute path
holds the copies folder, so the copies pattern starts at the root.
*/
async function checkJest(
    session: CheckSession,
    planned: ShippedPlannedCheck,
    options: CheckRunOptions,
): Promise<CheckResult> {
    const nested = planned.children;
    const isRoot = planned.scope.path === '';
    if (nested.length === 0 && !isRoot) return runCommandCheck(session, planned, options);
    if (planned.command === undefined) throw new Error(`${planned.check.id} has check code but no command.`);
    const paths = nested.map((path) =>
        posix.relative(planned.scope.path, path).replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`),
    );
    const canonicalRoot = realpathSync(session.root);
    const posixRoot = sep === '/' ? canonicalRoot : canonicalRoot.split(sep).join('/');
    const root = posixRoot.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
    const copies = COPIES_FOLDER.replaceAll(REGEXP_SYNTAX_CHARACTERS, String.raw`\$&`);
    const lookaheads = [
        ...(nested.length === 0 ? [] : [`(?!(?:.*/)?(?:${paths.join('|')})/)`]),
        ...(isRoot ? [`(?!(?:${root}/)?${copies}/)`] : []),
    ];
    const command = [
        ...planned.command,
        ...(nested.length === 0 ? [] : ['--passWithNoTests']),
        `^${lookaheads.join('')}`,
    ];
    return runCommandCheck(session, planned, { ...options, command });
}

export const JEST_CHECKS: Readonly<Record<string, CheckCode>> = {
    'jest/tests': { run: checkJest },
};
