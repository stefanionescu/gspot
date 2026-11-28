import { getLimit } from '#cli/settings/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { walkStatements } from '#cli/parsers/code/plpgsql.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { PlpgsqlStatement } from '#cli/types/parsers.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import type { FunctionBody } from '#cli/types/configurations/database.ts';
import { FUNCTION_SIZE_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';
import { readFunctionBodies } from '#cli/configurations/database/postgres/checks/functions/bodies.ts';
import { NESTING_STATEMENTS, FUNCTION_SIZE_LIMITS } from '#cli/config/configurations/postgres/functions.ts';

/**
Measure how deep blocks nest. Each IF, CASE, loop, and nested BEGIN block adds a level, and the statements that catch
an exception sit inside the block that they belong to.
*/
function measureNesting(statements: readonly PlpgsqlStatement[]): number {
    return Math.max(
        0,
        ...statements.map(({ kind, children, catches }) => {
            const inner = Math.max(
                measureNesting(children),
                ...catches.map((caught) => measureNesting(caught.statements)),
            );
            return NESTING_STATEMENTS.has(kind) ? inner + 1 : inner;
        }),
    );
}

async function countStatements(entry: FunctionBody, session: Session): Promise<number> {
    if (entry.plpgsql !== undefined) return walkStatements(entry.plpgsql.body).reduce((count) => count + 1, 0);
    if (entry.language !== 'sql' || entry.body === undefined) return 0;
    const parsed = await parseSqlFile(entry.body.text, session.cache);
    return parsed.statements.length;
}

async function checkFunctionSize(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const functions = await readFunctionBodies(session, planned, { frozen: false });
    const findings = await Promise.all(
        functions.map(async (entry) => {
            const counts = {
                max_function_lines: entry.codeLines,
                max_function_statements: await countStatements(entry, session),
                max_block_nesting: measureNesting(entry.plpgsql?.body ?? []),
                max_function_parameters: entry.inputs.length,
            };
            return FUNCTION_SIZE_LIMITS.flatMap(({ limit, rule, noun }) => {
                const maximum = getLimit(planned.scope.settings, limit, 'sql');
                const count = counts[limit];
                if (count <= maximum) return [];
                return [
                    {
                        file: entry.migration.path,
                        ...getPosition(entry.migration.text, entry.statement.start),
                        rule,
                        message: `${entry.name} has ${String(count)} ${noun}, over the limit of ${String(maximum)}.`,
                    },
                ];
            });
        }),
    );
    return findings.flat();
}

export const POSTGRES_FUNCTION_SIZE_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/function-size': { check: checkFunctionSize, explanations: FUNCTION_SIZE_EXPLANATIONS },
};
