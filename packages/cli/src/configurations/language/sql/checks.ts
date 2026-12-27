import { isActive } from '#cli/engine/plan/checks.ts';
import type { TrackedFile } from '#cli/types/repository.ts';
import { readTrackedText } from '#cli/system/files/reads.ts';
import { fixSqlfluff } from '#cli/configurations/language/sql/fix.ts';
import { runSqlFiles } from '#cli/configurations/language/sql/lint.ts';
import { SQLFLUFF_CHECK, KEYWORD_EXPLANATIONS } from '#cli/config/configurations/sql.ts';
import { fixKeywords, checkKeywords } from '#cli/configurations/language/sql/keywords.ts';
import type { CheckCode, CheckResult, CheckSession, PlannedCheck } from '#cli/types/engine.ts';
import { listProtectedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';

async function listWritableSql(session: CheckSession, planned: PlannedCheck): Promise<TrackedFile[]> {
    const protectedPaths = await listProtectedMigrations(session, planned);
    return planned.files.filter(({ path }) => !protectedPaths.has(path));
}

async function listKeywordFiles(
    session: CheckSession,
    planned: PlannedCheck,
    plannedChecks: PlannedCheck[],
): Promise<TrackedFile[]> {
    const files = await listWritableSql(session, planned);
    const paired = plannedChecks.find(
        ({ scope, check }) => scope.path === planned.scope.path && check.id === SQLFLUFF_CHECK,
    );
    if (paired === undefined || paired.skip !== undefined || !isActive(paired, session.selection)) return files;
    const shared = new Set(paired.files.map(({ path }) => path));
    return files.filter(({ path }) => !shared.has(path));
}

async function checkSqlfluff(session: CheckSession, planned: PlannedCheck): Promise<CheckResult> {
    const sources = new Map(planned.files.map(({ path }) => [path, readTrackedText(session.cache, path)]));
    return runSqlFiles(session, planned, sources);
}

export const SQL_CHECKS: Readonly<Record<string, CheckCode>> = {
    'sql/keywords': {
        check: checkKeywords,
        fix: fixKeywords,
        selectFixFiles: listKeywordFiles,
        explanations: KEYWORD_EXPLANATIONS,
    },
    'sql/sqlfluff': { run: checkSqlfluff, fixCommand: fixSqlfluff, selectFixFiles: listWritableSql },
};
