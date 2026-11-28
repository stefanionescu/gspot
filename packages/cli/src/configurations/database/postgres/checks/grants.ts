import type { GrantStmt } from '@pgsql/types';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { Migration } from '#cli/types/configurations/database.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { GRANT_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    GRANT_ALL_RULE,
    PUBLIC_CALL_RULE,
    GRANT_ALL_MESSAGE,
    TRIGGER_GRANT_RULE,
} from '#cli/config/configurations/postgres.ts';

function listGrantAll(migrations: Migration[], planned: PlannedCheck): CheckFinding[] {
    return listUnfrozenMigrations(migrations, planned)
        .flatMap((migration) => migration.statements.map((statement) => ({ migration, statement })))
        .filter(({ statement }) => {
            let grant: GrantStmt | undefined;
            if (statement.kind === 'GrantStmt') grant = statement.fields;
            else if (statement.kind === 'AlterDefaultPrivilegesStmt') grant = statement.fields.action;
            return grant?.is_grant === true && grant.privileges === undefined;
        })
        .map(({ migration, statement }) => ({
            file: migration.path,
            ...getPosition(migration.text, statement.start),
            rule: GRANT_ALL_RULE,
            message: GRANT_ALL_MESSAGE,
        }));
}

/**
Report who may call each function, from the final state of every migration: a REVOKE in a new migration fixes a grant
that a migration already made.
*/
function listCallerFindings(migrations: Migration[]): CheckFinding[] {
    const { functions } = buildDatabaseSchema(migrations);
    return functions
        .values()
        .flatMap(({ name, definer, trigger, callableByPublic, grants, definition }) => [
            ...(definer && callableByPublic && definition !== undefined
                ? [
                      {
                          file: definition.migration.path,
                          ...getPosition(definition.migration.text, definition.statement.start),
                          rule: PUBLIC_CALL_RULE,
                          message: `PUBLIC can run ${name}, a SECURITY DEFINER function. Revoke EXECUTE from PUBLIC, then grant it to the roles that call it.`,
                      },
                  ]
                : []),
            ...(trigger
                ? grants.map(({ role, migration, statement }) => ({
                      file: migration.path,
                      ...getPosition(migration.text, statement.start),
                      rule: TRIGGER_GRANT_RULE,
                      message: `${name} is a trigger function, which needs no EXECUTE grant: its trigger runs it. Revoke the grant to ${role}.`,
                  }))
                : []),
        ])
        .toArray();
}

export const POSTGRES_GRANTS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/grants': {
        check: async (session, planned) => {
            const migrations = await readParsedMigrations(session, planned);
            return [...listGrantAll(migrations, planned), ...listCallerFindings(migrations)];
        },
        explanations: GRANT_EXPLANATIONS,
    },
};
