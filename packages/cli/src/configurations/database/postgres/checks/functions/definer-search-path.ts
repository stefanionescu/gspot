import type { Session } from '#cli/types/tools.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import type { DatabaseFunction } from '#cli/types/configurations/database.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import {
    detectSearchPath,
    formatSearchPath,
} from '#cli/configurations/database/postgres/checks/functions/search-path.ts';
import {
    COPIED_PATH_MESSAGE,
    DEFINER_SEARCH_PATH_RULE,
    SECURITY_DEFINER_MESSAGE,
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

async function checkDefinerSearchPath(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const { functions } = buildDatabaseSchema(await readParsedMigrations(session, planned));
    return functions
        .values()
        .filter(({ definer }) => definer)
        .flatMap(({ migration, statement, settings }) => {
            const message = formatPathIssue(settings);
            return message === undefined
                ? []
                : [
                      {
                          file: migration.path,
                          ...getPosition(migration.text, statement.start),
                          rule: DEFINER_SEARCH_PATH_RULE,
                          message,
                      },
                  ];
        })
        .toArray();
}

export const DEFINER_SEARCH_PATH_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/definer-search-path': { check: checkDefinerSearchPath },
};
