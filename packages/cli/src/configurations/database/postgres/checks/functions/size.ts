import type { Session } from '#cli/types/tools.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import { listLimitFindings } from '#cli/configurations/limits.ts';
import type { PlpgsqlStatement } from '#cli/types/parsers/sql.ts';
import type { CheckFinding, PlannedCheck } from '#cli/types/engine.ts';
import type { MigrationCheck } from '#cli/types/configurations/postgres/schema.ts';

import {
    readFunctionBodies,
    countBodyStatements,
} from '#cli/configurations/database/postgres/checks/functions/bodies.ts';
import {
    NESTING_STATEMENTS,
    FUNCTION_FINGERPRINT,
    POSTGRES_FUNCTION_SIZE_EXPLANATIONS,
} from '#cli/config/configurations/postgres/functions.ts';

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

async function checkFunctionSize(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const functions = await readFunctionBodies(session, planned, { includeFrozen: false });
    const findings = await Promise.all(
        functions.map(async (entry) => {
            const statements = await countBodyStatements(entry, session);
            const counts = {
                max_function_lines: entry.codeLines,
                ...(statements !== undefined && { max_function_statements: statements }),
                max_block_nesting: measureNesting(entry.plpgsql?.body ?? []),
                max_function_parameters: entry.inputs.length,
            };
            return listLimitFindings(planned, 'sql', { name: entry.key, counts }).map(({ rule, message }) => ({
                file: entry.migration.path,
                ...getPosition(entry.migration.text, entry.statement.start),
                rule,
                fingerprint: entry.key,
                message,
            }));
        }),
    );
    return findings.flat();
}

export const POSTGRES_FUNCTION_SIZE_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/function-size': {
        check: checkFunctionSize,
        explanations: POSTGRES_FUNCTION_SIZE_EXPLANATIONS,
        fingerprint: FUNCTION_FINGERPRINT,
    },
};
