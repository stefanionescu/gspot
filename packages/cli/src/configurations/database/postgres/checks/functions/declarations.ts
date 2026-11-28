import type { Session } from '#cli/types/tools.ts';
import type { RunCache } from '#cli/types/system.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import type { DatabaseFunction } from '#cli/types/configurations/database.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { parsePlpgsql, walkStatements, readFunctionLanguage } from '#cli/parsers/code/plpgsql.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { FUNCTION_DECLARATION_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';
import { TRANSACTION_CONTROL_KINDS, FUNCTION_DECLARATION_RULES } from '#cli/config/configurations/postgres.ts';

type Definition = NonNullable<DatabaseFunction['definition']>;

/**
Tell whether the PL/pgSQL body of a definition commits or rolls back.
*/
async function controlsTransactions({ migration, statement }: Definition, cache: RunCache): Promise<boolean> {
    if (readFunctionLanguage(statement) !== 'plpgsql') return false;
    const parsed = await parsePlpgsql(migration.text.slice(statement.start, statement.end), cache);
    return walkStatements(parsed?.body ?? []).some(({ kind }) => TRANSACTION_CONTROL_KINDS.has(kind));
}

/**
Tell whether a function needs a SET search_path that it lacks. postgres/definer-search-path covers a SECURITY DEFINER
function, and Postgres refuses COMMIT and ROLLBACK in a procedure that has a SET clause.
*/
async function needsSearchPath(routine: DatabaseFunction, definition: Definition, cache: RunCache): Promise<boolean> {
    if (routine.definer || routine.path) return false;
    if (definition.statement.fields.is_procedure !== true) return true;
    return !(await controlsTransactions(definition, cache));
}

async function listFunctionFindings(routine: DatabaseFunction, cache: RunCache): Promise<CheckFinding[]> {
    const { name, volatility, trigger, definition } = routine;
    if (definition === undefined) return [];
    const at = {
        file: definition.migration.path,
        ...getPosition(definition.migration.text, definition.statement.start),
    };
    // A trigger function needs no volatility, and Postgres takes none for a procedure.
    const isProcedure = definition.statement.fields.is_procedure === true;
    const isNeedsVolatility = !trigger && !isProcedure && volatility === undefined;
    return [
        ...((await needsSearchPath(routine, definition, cache))
            ? [
                  {
                      ...at,
                      rule: FUNCTION_DECLARATION_RULES.searchPath,
                      message: `${name} sets no search_path. Add SET search_path = '' to it, or run ALTER FUNCTION ... SET search_path = '' in a new migration.`,
                  },
              ]
            : []),
        ...(isNeedsVolatility
            ? [
                  {
                      ...at,
                      rule: FUNCTION_DECLARATION_RULES.volatility,
                      message: `${name} declares no volatility. Mark it IMMUTABLE, STABLE, or VOLATILE, or run ALTER FUNCTION ... STABLE in a new migration.`,
                  },
              ]
            : []),
    ];
}

/**
Report the functions that set no search_path or declare no volatility, from the final state of every migration: an
ALTER FUNCTION in a new migration fixes a function that a migration already created.
*/
async function checkFunctionDeclarations(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const { functions } = buildDatabaseSchema(await readParsedMigrations(session, planned));
    const findings = await Promise.all(
        functions.values().map(async (routine) => listFunctionFindings(routine, session.cache)),
    );
    return findings.flat();
}

export const FUNCTION_DECLARATIONS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/function-declarations': {
        check: checkFunctionDeclarations,
        explanations: FUNCTION_DECLARATION_EXPLANATIONS,
    },
};
