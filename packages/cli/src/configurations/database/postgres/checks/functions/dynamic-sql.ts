import { isTable } from '#cli/system/tables.ts';
import type { Session } from '#cli/types/tools.ts';
import { parseSqlFile } from '#cli/parsers/code/sql.ts';
import { walkStatements } from '#cli/parsers/code/plpgsql.ts';
import type { PlannedCheck } from '#cli/types/engine/plan.ts';
import type { CheckCode, CheckFinding } from '#cli/types/engine/run.ts';
import { DYNAMIC_SQL_EXPLANATIONS } from '#cli/configurations/database/postgres/explanations.ts';
import { readFunctionBodies } from '#cli/configurations/database/postgres/checks/functions/bodies.ts';

import {
    UNQUOTED_FORMAT,
    FORMAT_FUNCTION,
    DYNAMIC_SQL_RULE,
    DYNAMIC_SQL_MESSAGE,
    CONCATENATION_OPERATOR,
} from '#cli/config/configurations/postgres.ts';

function* walkNodes(value: unknown): Generator<[string, Record<string, unknown>]> {
    if (Array.isArray(value)) {
        for (const node of value) yield* walkNodes(node);
        return;
    }
    if (!isTable(value)) return;
    for (const [key, fields] of Object.entries(value)) {
        if (isTable(fields)) yield [key, fields];
        yield* walkNodes(fields);
    }
}

function readStrings(value: unknown): string[] {
    return walkNodes(value)
        .filter(([key]) => key === 'String')
        .flatMap(([, fields]) => (typeof fields['sval'] === 'string' ? [fields['sval']] : []))
        .toArray();
}

function readFormatPattern(fields: Record<string, unknown>): string | undefined {
    const values: unknown[] = Array.isArray(fields['args']) ? fields['args'] : [];
    // A string constant holds its text as `A_Const.sval.sval`.
    const constant = isTable(values[0]) ? values[0]['A_Const'] : undefined;
    const pattern = isTable(constant) && isTable(constant['sval']) ? constant['sval']['sval'] : undefined;
    return typeof pattern === 'string' ? pattern : undefined;
}

/**
Tell whether an expression joins text with `||`, or puts a value unquoted into `format()` with `%s`.
*/
function isJoinedText(key: string, fields: Record<string, unknown>): boolean {
    if (key === 'A_Expr') return readStrings(fields['name']).includes(CONCATENATION_OPERATOR);
    if (key !== 'FuncCall' || readStrings(fields['funcname']).at(-1)?.toLowerCase() !== FORMAT_FUNCTION) return false;
    return readFormatPattern(fields)?.includes(UNQUOTED_FORMAT) === true;
}

async function buildsJoinedText(expression: string, session: Session): Promise<boolean> {
    const { statements } = await parseSqlFile(`SELECT ${expression}`, session.cache);
    return walkNodes(statements.map(({ fields }) => fields)).some(([key, fields]) => isJoinedText(key, fields));
}

async function checkDynamicSql(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const functions = await readFunctionBodies(session, planned, { frozen: true });
    const findings = await Promise.all(
        functions.flatMap(({ plpgsql, migration, firstLine }) =>
            walkStatements(plpgsql?.body ?? [])
                .flatMap(({ dynamic, line }) => (dynamic === undefined ? [] : [{ dynamic, line }]))
                .map(async ({ dynamic, line }) =>
                    (await buildsJoinedText(dynamic, session))
                        ? [
                              {
                                  file: migration.path,
                                  line: firstLine + line - 1,
                                  rule: DYNAMIC_SQL_RULE,
                                  message: DYNAMIC_SQL_MESSAGE,
                              },
                          ]
                        : [],
                )
                .toArray(),
        ),
    );
    return findings.flat();
}

export const POSTGRES_DYNAMIC_SQL_CHECKS: Readonly<Record<string, CheckCode>> = {
    'postgres/dynamic-sql': { check: checkDynamicSql, explanations: DYNAMIC_SQL_EXPLANATIONS },
};
