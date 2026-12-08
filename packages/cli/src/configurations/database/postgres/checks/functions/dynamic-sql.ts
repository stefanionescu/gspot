import type { Node } from '@pgsql/types';
import type { Session } from '#cli/types/tools.ts';
import { walkStatements } from '#cli/parsers/code/plpgsql.ts';
import { parseSqlFile, walkSqlNodes } from '#cli/parsers/code/sql.ts';
import type { CheckCode, CheckFinding, PlannedCheck } from '#cli/types/engine.ts';
import { qualifyNameList } from '#cli/configurations/database/postgres/checks/schema/names.ts';
import { readFunctionBodies } from '#cli/configurations/database/postgres/checks/functions/bodies.ts';

import {
    UNQUOTED_FORMAT,
    FORMAT_FUNCTION,
    DYNAMIC_SQL_RULE,
    DYNAMIC_SQL_MESSAGE,
    FUNCTION_FINGERPRINT,
    STRING_CONSTANT_PATH,
    CONCATENATION_OPERATOR,
    DYNAMIC_SQL_EXPLANATIONS,
} from '#cli/config/configurations/postgres/functions.ts';

function listStrings(value: unknown): string[] {
    return walkSqlNodes(value)
        .filter(([key]) => key === 'String')
        .flatMap(([, fields]) => (typeof fields['sval'] === 'string' ? [fields['sval']] : []))
        .toArray();
}

function getFormatPattern(fields: Record<string, unknown>): string | undefined {
    const values: unknown[] = Array.isArray(fields['args']) ? fields['args'] : [];
    let node: unknown = values[0];
    for (const key of STRING_CONSTANT_PATH) {
        node =
            typeof node === 'object' && node !== null && !Array.isArray(node) && !(node instanceof Date)
                ? (node as Record<string, unknown>)[key]
                : undefined;
    }
    return typeof node === 'string' ? node : undefined;
}

/**
Tell whether an expression joins text with `||`, or puts a value unquoted into `format()` with `%s`.
*/
function isJoinedText(key: string, fields: Record<string, unknown>): boolean {
    if (key === 'A_Expr') return listStrings(fields['name']).includes(CONCATENATION_OPERATOR);
    if (key !== 'FuncCall') return false;
    const name = qualifyNameList(fields['funcname'] as Node[] | undefined);
    if (name.slice(name.indexOf('.') + 1).toLowerCase() !== FORMAT_FUNCTION) return false;
    return getFormatPattern(fields)?.includes(UNQUOTED_FORMAT) === true;
}

async function hasJoinedText(expression: string, session: Session): Promise<boolean> {
    const { statements } = await parseSqlFile(`SELECT ${expression}`, session.cache);
    return walkSqlNodes(statements.map(({ fields }) => fields)).some(([key, fields]) => isJoinedText(key, fields));
}

async function checkDynamicSql(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const functions = await readFunctionBodies(session, planned, { frozen: true });
    const findings = await Promise.all(
        functions.flatMap(({ key, plpgsql, migration, firstLine }) =>
            walkStatements(plpgsql?.body ?? [])
                .flatMap(({ dynamic, line }) => (dynamic === undefined ? [] : [{ dynamic, line }]))
                .map(async ({ dynamic, line }) =>
                    (await hasJoinedText(dynamic, session))
                        ? [
                              {
                                  file: migration.path,
                                  line: firstLine + line - 1,
                                  rule: DYNAMIC_SQL_RULE,
                                  fingerprint: key,
                                  message: `${key}: ${DYNAMIC_SQL_MESSAGE}`,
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
    'postgres/dynamic-sql': {
        check: checkDynamicSql,
        explanations: DYNAMIC_SQL_EXPLANATIONS,
        fingerprint: FUNCTION_FINGERPRINT,
    },
};
