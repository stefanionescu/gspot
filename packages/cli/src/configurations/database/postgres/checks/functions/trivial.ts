import { getLimit } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { readText } from '#cli/system/files/reads.ts';
import { escapeRegExp } from '#cli/system/patterns.ts';
import { isReadableFile } from '#cli/engine/plan/files.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import { findFunctionBody } from '#cli/parsers/code/plpgsql.ts';
import type { Migration } from '#cli/types/configurations/database.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { blankText, replaceRanges } from '#cli/system/text/positions.ts';
import { TRIVIAL_FUNCTION_ADVICE } from '#cli/config/configurations/shared.ts';
import { splitName } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { readFunctionBodies } from '#cli/configurations/database/postgres/checks/functions/bodies.ts';
import { TRIVIAL_FUNCTION_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';
import { MANAGING_STATEMENTS, TRIVIAL_FUNCTION_RULE } from '#cli/config/configurations/postgres/functions.ts';

import {
    readParsedMigrations,
    buildStatementFinding,
} from '#cli/configurations/database/postgres/checks/migrations.ts';

/**
Read the texts where a function may be called: every source file of the repository that the check reads, so that
`.rpc('name')` in app code counts. In the migrations, the header of each CREATE FUNCTION and the statements that only
manage a function are blanked, because a name there calls nothing.
*/
function readCallerTexts(session: Session, planned: PlannedCheck, migrations: Migration[]): string[] {
    const migrationPaths = new Set(migrations.map(({ path }) => path));
    const blanked = migrations.map(({ text, statements }) => {
        const ranges = statements.flatMap((statement) => {
            if (statement.kind === 'CreateFunctionStmt')
                return [{ start: statement.start, end: findFunctionBody(text, statement)?.start ?? statement.end }];
            return MANAGING_STATEMENTS.has(statement.kind) ? [{ start: statement.start, end: statement.end }] : [];
        });
        return replaceRanges(text, blankText(text), ranges);
    });
    const sources = session.repository.files
        .filter(
            (file) =>
                file.kind === 'source' &&
                !migrationPaths.has(file.path) &&
                isReadableFile(session, planned.check, file),
        )
        .map(({ path }) => readText(session.cache, path));
    return [...blanked, ...sources];
}

function countPlaces(texts: readonly string[], names: readonly string[]): Map<string, number> {
    const counts = new Map<string, number>();
    if (names.length === 0) return counts;
    const pattern = new RegExp(
        String.raw`(?<![\w$])(?:${names.map((name) => escapeRegExp(name)).join('|')})(?![\w$])`,
        'giu',
    );
    for (const text of texts)
        for (const [match] of text.matchAll(pattern)) {
            const name = match.toLowerCase();
            counts.set(name, (counts.get(name) ?? 0) + 1);
        }
    return counts;
}

async function checkTrivialFunctions(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const limit = getLimit(planned.scope.settings, 'trivial_function_lines', 'sql');
    const functions = await readFunctionBodies(session, planned, { frozen: false });
    const small = functions.filter(
        ({ trigger, grants, body, codeLines }) =>
            !trigger && grants.length === 0 && body !== undefined && codeLines <= limit,
    );
    const migrations = await readParsedMigrations(session, planned);
    const named = small.map((routine) => ({ routine, bareName: splitName(routine.name)[1].toLowerCase() }));
    const places = countPlaces(readCallerTexts(session, planned, migrations), [
        ...new Set(named.map(({ bareName }) => bareName)),
    ]);
    return named
        .filter(({ bareName }) => (places.get(bareName) ?? 0) <= 1)
        .map(({ routine: { name, codeLines, migration, statement } }) =>
            buildStatementFinding(
                migration,
                statement,
                TRIVIAL_FUNCTION_RULE,
                `${name} has ${String(codeLines)} code lines, and one place calls it at most. ${TRIVIAL_FUNCTION_ADVICE}`,
            ),
        );
}

export const POSTGRES_TRIVIAL_FUNCTIONS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/trivial-functions': { check: checkTrivialFunctions, explanations: TRIVIAL_FUNCTION_EXPLANATIONS },
};
