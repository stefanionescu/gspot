import type { Session } from '#cli/types/tools.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { hasCommentAbove } from '#cli/configurations/database/postgres/checks/layout/masked-text.ts';
import type { MigrationCheck, DatabaseFunction } from '#cli/types/configurations/postgres/schema.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    detectSearchPath,
    formatSearchPath,
} from '#cli/configurations/database/postgres/checks/functions/search-path.ts';
import {
    COPIED_PATH_MESSAGE,
    DEFINER_REASON_RULE,
    FUNCTION_FINGERPRINT,
    DEFINER_REASON_MESSAGE,
    DEFINER_SEARCH_PATH_RULE,
    SECURITY_DEFINER_MESSAGE,
    DEFINER_FUNCTION_EXPLANATIONS,
} from '#cli/config/configurations/postgres/functions.ts';

/**
Format what makes the search_path of a SECURITY DEFINER function unsafe: none, one that the session of the migration
chooses, or one that names a schema where other roles can create objects.
*/
function formatPathIssue(settings: DatabaseFunction['settings']): string | undefined {
    const kind = detectSearchPath(settings);
    if (kind === 'missing') return SECURITY_DEFINER_MESSAGE;
    if (kind === 'unknown') return COPIED_PATH_MESSAGE;
    if (kind !== 'exposed') return undefined;
    return `This SECURITY DEFINER function sets ${formatSearchPath(settings)}, where other roles can create the objects it uses. Set search_path = '' and qualify every name inside it.`;
}

/**
Report each SECURITY DEFINER function as the migrations leave it: an unsafe search_path at the statement that last
changed its security or search path, and a missing reason at its last CREATE, when that CREATE sits after the frozen
migrations.
*/
async function checkDefinerSearchPath(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const migrations = await readParsedMigrations(session, planned);
    const unfrozenPaths = new Set(listUnfrozenMigrations(migrations, planned).map(({ path }) => path));
    return buildDatabaseSchema(migrations, session.cache)
        .functions.entries()
        .filter(([, { definer }]) => definer)
        .flatMap(([key, { migration, statement, settings, definition }]) => {
            const message = formatPathIssue(settings);
            return [
                ...(message === undefined
                    ? []
                    : [
                          {
                              file: migration.path,
                              ...getPosition(migration.text, statement.start),
                              rule: DEFINER_SEARCH_PATH_RULE,
                              fingerprint: key,
                              message: `${key}: ${message}`,
                          },
                      ]),
                ...(definition === undefined ||
                !unfrozenPaths.has(definition.migration.path) ||
                hasCommentAbove(definition.migration.text, definition.statement.start, session.cache)
                    ? []
                    : [
                          {
                              file: definition.migration.path,
                              ...getPosition(definition.migration.text, definition.statement.start),
                              rule: DEFINER_REASON_RULE,
                              fingerprint: key,
                              message: `${key}: ${DEFINER_REASON_MESSAGE}`,
                          },
                      ]),
            ];
        })
        .toArray();
}

export const DEFINER_SEARCH_PATH_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/definer-search-path': {
        check: checkDefinerSearchPath,
        explanations: DEFINER_FUNCTION_EXPLANATIONS,
        fingerprint: FUNCTION_FINGERPRINT,
    },
};
