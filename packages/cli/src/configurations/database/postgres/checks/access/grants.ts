import type { GrantStmt } from '@pgsql/types';
import type { Level } from '#cli/types/settings.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck, CheckFinding } from '#cli/types/engine.ts';
import { FUNCTION_FINGERPRINT } from '#cli/config/configurations/postgres/functions.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import type { Migration, MigrationCheck, DatabaseFunction } from '#cli/types/configurations/postgres/schema.ts';

import {
    readParsedMigrations,
    listUnfrozenMigrations,
} from '#cli/configurations/database/postgres/checks/migrations.ts';
import {
    GRANT_ALL_RULE,
    PUBLIC_CALL_RULE,
    GRANT_ALL_MESSAGE,
    TRIGGER_GRANT_RULE,
    GRANT_EXPLANATIONS,
} from '#cli/config/configurations/postgres/access.ts';

function listGrantAllFindings(migrations: Migration[], planned: PlannedCheck): CheckFinding[] {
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
Report a function that PUBLIC can still run: a SECURITY DEFINER function at every level, and every other function at
level all.
*/
function listPublicFindings(key: string, routine: DatabaseFunction, level: Level): CheckFinding[] {
    const { definer, callableByPublic, definition } = routine;
    if (!callableByPublic || definition === undefined || (!definer && level !== 'all')) return [];
    const kind = definer ? 'a SECURITY DEFINER function' : 'a function';
    const message = routine.uncertainAccess
        ? `The creator of ${key} is unknown. A different role's defaults could allow PUBLIC to run it. Set the creating role explicitly or revoke EXECUTE on this function from PUBLIC.`
        : `${key} is ${kind} that PUBLIC can run. Revoke EXECUTE from PUBLIC, then grant it to the roles that call it.`;
    return [
        {
            file: definition.migration.path,
            ...getPosition(definition.migration.text, definition.statement.start),
            rule: PUBLIC_CALL_RULE,
            fingerprint: key,
            message,
        },
    ];
}

/**
Report who may call each function, from the final state of every migration: a REVOKE in a new migration fixes a grant
that a migration already made.
*/
function listCallerFindings({ functions }: ReturnType<typeof buildDatabaseSchema>, level: Level): CheckFinding[] {
    return functions
        .entries()
        .flatMap(([key, target]) => [
            ...listPublicFindings(key, target, level),
            ...(target.trigger
                ? target.grants.map(({ role, migration, statement }) => ({
                      file: migration.path,
                      ...getPosition(migration.text, statement.start),
                      rule: TRIGGER_GRANT_RULE,
                      fingerprint: key,
                      message: `${key} is a trigger function, which needs no EXECUTE grant: its trigger runs it. Revoke the grant to ${role}.`,
                  }))
                : []),
        ])
        .toArray();
}

export const POSTGRES_GRANTS_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/grants': {
        check: async (session, planned) => {
            const migrations = await readParsedMigrations(session, planned);
            return [
                ...listGrantAllFindings(migrations, planned),
                ...listCallerFindings(buildDatabaseSchema(migrations, session.cache), session.settings.level),
            ];
        },
        explanations: GRANT_EXPLANATIONS,
        fingerprint: FUNCTION_FINGERPRINT,
    },
};
