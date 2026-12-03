import type { Level } from '#cli/types/settings.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { GRANT_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';
import type { Schema, Migration, DatabaseFunction } from '#cli/types/configurations/database.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import {
    GRANT_ALL_RULE,
    PUBLIC_CALL_RULE,
    GRANT_ALL_MESSAGE,
    TRIGGER_GRANT_RULE,
} from '#cli/config/configurations/postgres/access.ts';

/**
Report each GRANT ALL that still holds once every migration has run, so that a REVOKE ALL in a new migration fixes a
grant that a migration already made. A statement that grants to several roles or objects is reported once.
*/
function listGrantAll(migrations: Migration[], schema: Schema): CheckFinding[] {
    const holding = schema.grantAllStatements
        .values()
        .flatMap((grants) => grants.values())
        .toArray();
    return migrations.flatMap((migration) =>
        [...new Set(holding.filter((held) => held.migration === migration).map(({ statement }) => statement.start))]
            .toSorted((first, second) => first - second)
            .map((start) => ({
                file: migration.path,
                ...getPosition(migration.text, start),
                rule: GRANT_ALL_RULE,
                message: GRANT_ALL_MESSAGE,
            })),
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
    return [
        {
            file: definition.migration.path,
            ...getPosition(definition.migration.text, definition.statement.start),
            rule: PUBLIC_CALL_RULE,
            message: `PUBLIC can run ${kind}. Revoke EXECUTE from PUBLIC, then grant it to the roles that call it.`,
        },
    ];
}

/**
Report who may call each function, from the final state of every migration: a REVOKE in a new migration fixes a grant
that a migration already made.
*/
function listCallerFindings({ functions }: Schema, level: Level): CheckFinding[] {
    return functions
        .values()
        .flatMap((target) => [
            ...listPublicFindings(target, level),
            ...(target.trigger
                ? target.grants.map(({ role, migration, statement }) => ({
                      file: migration.path,
                      ...getPosition(migration.text, statement.start),
                      rule: TRIGGER_GRANT_RULE,
                      message: `${target.name} is a trigger function, which needs no EXECUTE grant: its trigger runs it. Revoke the grant to ${role}.`,
                  }))
                : []),
        ])
        .toArray();
}

export const POSTGRES_GRANTS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/grants': {
        check: async (session, planned) => {
            const migrations = await readParsedMigrations(session, planned);
            const schema = buildDatabaseSchema(migrations);
            return [...listGrantAll(migrations, schema), ...listCallerFindings(schema, session.settings.level)];
        },
        explanations: GRANT_EXPLANATIONS,
    },
};
