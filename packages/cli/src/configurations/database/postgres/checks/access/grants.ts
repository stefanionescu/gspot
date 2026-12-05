import type { GrantStmt } from '@pgsql/types';
import type { Level } from '#cli/types/settings.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import type { Migration, DatabaseFunction } from '#cli/types/configurations/postgres.ts';
import { GRANT_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import {
    GRANT_ALL_RULE,
    PUBLIC_CALL_RULE,
    GRANT_ALL_MESSAGE,
    TRIGGER_GRANT_RULE,
} from '#cli/config/configurations/postgres/access.ts';
import {
    readParsedMigrations,
    buildStatementFinding,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';

function listGrantAll(migrations: Migration[], planned: PlannedCheck): CheckFinding[] {
    return listUnfrozenMigrations(migrations, planned)
        .flatMap((migration) => migration.statements.map((statement) => ({ migration, statement })))
        .filter(({ statement }) => {
            let grant: GrantStmt | undefined;
            if (statement.kind === 'GrantStmt') grant = statement.fields;
            else if (statement.kind === 'AlterDefaultPrivilegesStmt') grant = statement.fields.action;
            return grant?.is_grant === true && grant.privileges === undefined;
        })
        .map(({ migration, statement }) =>
            buildStatementFinding(migration, statement, GRANT_ALL_RULE, GRANT_ALL_MESSAGE),
        );
}

/**
Report a function that PUBLIC can still run: a SECURITY DEFINER function at every level, and every other function at
level all.
*/
function listPublicFindings(target: DatabaseFunction, level: Level): CheckFinding[] {
    const { name, definer, callableByPublic, definition } = target;
    if (!callableByPublic || definition === undefined || (!definer && level !== 'all')) return [];
    const kind = definer ? `${name}, a SECURITY DEFINER function` : name;
    const message = `PUBLIC can run ${kind}. Revoke EXECUTE from PUBLIC, then grant it to the roles that call it.`;
    return [buildStatementFinding(definition.migration, definition.statement, PUBLIC_CALL_RULE, message)];
}

/**
Report who may call each function, from the final state of every migration: a REVOKE in a new migration fixes a grant
that a migration already made.
*/
function listCallerFindings(migrations: Migration[], level: Level): CheckFinding[] {
    const { functions } = buildDatabaseSchema(migrations);
    return functions
        .values()
        .flatMap((target) => [
            ...listPublicFindings(target, level),
            ...(target.trigger
                ? target.grants.map(({ role, migration, statement }) =>
                      buildStatementFinding(
                          migration,
                          statement,
                          TRIGGER_GRANT_RULE,
                          `${target.name} is a trigger function, which needs no EXECUTE grant: its trigger runs it. Revoke the grant to ${role}.`,
                      ),
                  )
                : []),
        ])
        .toArray();
}

export const POSTGRES_GRANTS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/grants': {
        check: async (session, planned) => {
            const migrations = await readParsedMigrations(session, planned);
            return [...listGrantAll(migrations, planned), ...listCallerFindings(migrations, session.settings.level)];
        },
        explanations: GRANT_EXPLANATIONS,
    },
};
