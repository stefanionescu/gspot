import type { Session } from '#cli/types/tools.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { FUNCTION_DECLARATION_RULES } from '#cli/config/configurations/postgres.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';
import { FUNCTION_DECLARATION_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';

/**
Report the functions that set no search_path or declare no volatility, from the final state of every migration: an
ALTER FUNCTION in a new migration fixes a function that a migration already created. postgres/definer-search-path
covers the search_path of a SECURITY DEFINER function, and a trigger function needs no volatility.
*/
async function checkFunctionDeclarations(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const { functions } = buildDatabaseSchema(await readParsedMigrations(session, planned));
    return functions
        .values()
        .flatMap(({ name, definer, path, volatility, trigger, definition }) => {
            if (definition === undefined) return [];
            const at = {
                file: definition.migration.path,
                ...getPosition(definition.migration.text, definition.statement.start),
            };
            return [
                ...(definer || path
                    ? []
                    : [
                          {
                              ...at,
                              rule: FUNCTION_DECLARATION_RULES.searchPath,
                              message: `${name} sets no search_path. Add SET search_path = '' to it, or run ALTER FUNCTION ... SET search_path = '' in a new migration.`,
                          },
                      ]),
                ...(trigger || volatility !== undefined
                    ? []
                    : [
                          {
                              ...at,
                              rule: FUNCTION_DECLARATION_RULES.volatility,
                              message: `${name} declares no volatility. Mark it IMMUTABLE, STABLE, or VOLATILE, or run ALTER FUNCTION ... STABLE in a new migration.`,
                          },
                      ]),
            ];
        })
        .toArray();
}

export const FUNCTION_DECLARATIONS_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/function-declarations': {
        check: checkFunctionDeclarations,
        explanations: FUNCTION_DECLARATION_EXPLANATIONS,
    },
};
