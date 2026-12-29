import { getLimit } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import type { MigrationCheck } from '#cli/types/configurations/postgres/schema.ts';

import {
    readFunctionBodies,
    countBodyStatements,
} from '#cli/configurations/database/postgres/checks/functions/bodies.ts';
import {
    FUNCTION_FINGERPRINT,
    TRIVIAL_FUNCTION_RULE,
    POSTGRES_TRIVIAL_EXPLANATIONS,
} from '#cli/config/configurations/postgres/functions.ts';

/**
Report each function whose last definition comes after the frozen migrations and whose SQL or PL/pgSQL body holds
`limits.sql.trivial_function_statements` statements or fewer.
*/
async function checkTrivialFunctions(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const limit = getLimit(planned.scope.settings, 'trivial_function_statements', 'sql');
    const functions = await readFunctionBodies(session, planned, { includeFrozen: false });
    const findings = await Promise.all(
        functions.map(async (entry): Promise<CheckFinding[]> => {
            if (entry.trigger) return [];
            const count = await countBodyStatements(entry, session);
            if (count === undefined || count > limit) return [];
            const { key, migration, statement } = entry;
            return [
                {
                    file: migration.path,
                    ...getPosition(migration.text, statement.start),
                    rule: TRIVIAL_FUNCTION_RULE,
                    fingerprint: key,
                    message: `${key} has ${String(count)} statement${count === 1 ? '' : 's'}. Functions with ${String(limit)} or fewer statements are reported. Check callers, grants, and external uses before deciding whether to inline it.`,
                },
            ];
        }),
    );
    return findings.flat();
}

export const POSTGRES_TRIVIAL_FUNCTIONS_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/trivial-functions': {
        check: checkTrivialFunctions,
        explanations: POSTGRES_TRIVIAL_EXPLANATIONS,
        fingerprint: FUNCTION_FINGERPRINT,
    },
};
