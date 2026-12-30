import type { Session } from '#cli/types/tools.ts';
import type { RunCache } from '#cli/types/system.ts';
import { getPosition } from '#cli/system/text/positions.ts';
import type { SqlNodeFields } from '#cli/types/parsers/sql.ts';
import type { CheckFinding, PlannedCheck } from '#cli/types/engine.ts';
import { parsePlpgsql, walkStatements } from '#cli/parsers/code/sql/plpgsql.ts';
import { parseSqlFile, walkSqlNodes } from '#cli/parsers/code/sql/statements.ts';
import { findDollarBody, getFunctionLanguage } from '#cli/parsers/code/sql/bodies.ts';
import { readParsedMigrations } from '#cli/configurations/database/postgres/checks/migrations.ts';
import { buildDatabaseSchema } from '#cli/configurations/database/postgres/checks/schema/build.ts';

import {
    detectSearchPath,
    formatSearchPath,
} from '#cli/configurations/database/postgres/checks/functions/search-path.ts';
import type {
    MigrationCheck,
    DatabaseFunction,
    FunctionDefinition,
} from '#cli/types/configurations/postgres/schema.ts';
import {
    FUNCTION_FINGERPRINT,
    INLINED_VOLATILITIES,
    SCALAR_SELECT_CLAUSES,
    TRANSACTION_CONTROL_KINDS,
    FUNCTION_DECLARATION_RULES,
    FUNCTION_DECLARATION_EXPLANATIONS,
} from '#cli/config/configurations/postgres/functions.ts';

/**
Tell whether the PL/pgSQL body of a definition commits or rolls back.
*/
async function hasTransactionControl({ migration, statement }: FunctionDefinition, cache: RunCache): Promise<boolean> {
    if (getFunctionLanguage(statement) !== 'plpgsql') return false;
    const parsed = await parsePlpgsql(migration.text.slice(statement.start, statement.end), cache);
    return walkStatements(parsed?.body ?? []).some(({ kind }) => TRANSACTION_CONTROL_KINDS.has(kind));
}

/**
Tell whether a SELECT is one that the planner inlines as a scalar expression: one result, no subquery, no set
operation, and none of the clauses that read rows, such as FROM.
*/
function isScalarSelect(select: SqlNodeFields['SelectStmt']): boolean {
    const { targetList = [], op } = select;
    if (targetList.length !== 1 || (op !== undefined && op !== 'SETOP_NONE')) return false;
    const hasSubquery = walkSqlNodes(targetList).some(([kind]) => kind === 'SubLink');
    return !hasSubquery && SCALAR_SELECT_CLAUSES.every((clause) => select[clause] === undefined);
}

/**
Parse the one SELECT of a SQL function, which the planner may inline. A function of another language, and a body of
another statement or of more than one statement, have none.
*/
async function parseInlineSelect(
    { migration, statement }: FunctionDefinition,
    cache: RunCache,
): Promise<SqlNodeFields['SelectStmt'] | undefined> {
    const body = findDollarBody(migration.text, statement);
    if (getFunctionLanguage(statement) !== 'sql' || body === undefined) return undefined;
    const { statements } = await parseSqlFile(body.text, cache);
    const [select] = statements;
    return select?.kind === 'SelectStmt' && statements.length === 1 ? select.fields : undefined;
}

/**
Tell whether the planner inlines a SQL function into the query that calls it. These are the conditions of the PostgreSQL
wiki: a function that is not STRICT and has no SET clause of any setting, with a body of one SELECT, that is either
set-returning and STABLE or IMMUTABLE, or scalar with a SELECT that isScalarSelect accepts. A SECURITY DEFINER function
never gets here.
*/
async function isInlined(routine: DatabaseFunction, definition: FunctionDefinition, cache: RunCache): Promise<boolean> {
    if (routine.settings.size > 0 || routine.strict) return false;
    const select = await parseInlineSelect(definition, cache);
    if (select === undefined) return false;
    if (definition.statement.fields.returnType?.setof === true)
        return INLINED_VOLATILITIES.has(routine.volatility ?? '');
    return isScalarSelect(select);
}

/**
Tell whether a function that sets no search_path needs one. postgres/definer-search-path covers a SECURITY DEFINER
function, and PostgreSQL resolves the names of a SQL-standard body, `BEGIN ATOMIC ... END` or `RETURN`, when it creates
the function. PostgreSQL refuses COMMIT and ROLLBACK in a procedure that has a SET clause, and a SET clause stops the
planner from inlining a SQL function.
*/
async function isSearchPathRequired(
    routine: DatabaseFunction,
    definition: FunctionDefinition,
    cache: RunCache,
): Promise<boolean> {
    if (routine.definer || definition.statement.fields.sql_body !== undefined) return false;
    if (definition.statement.fields.is_procedure === true) return !(await hasTransactionControl(definition, cache));
    return !(await isInlined(routine, definition, cache));
}

/**
Format what is wrong with the search_path of a function: none where it needs one, one that FROM CURRENT copies, or
one that names a schema other than `pg_catalog` and `pg_temp`. postgres/definer-search-path reports a SECURITY DEFINER
function that sets none, that copies one FROM CURRENT, or whose search_path names `public` or `"$user"`.
*/
async function formatSearchPathIssue(
    key: string,
    { routine, definition }: { routine: DatabaseFunction; definition: FunctionDefinition },
    cache: RunCache,
): Promise<string | undefined> {
    const kind = detectSearchPath(routine.settings);
    if (kind === 'missing')
        return (await isSearchPathRequired(routine, definition, cache))
            ? `${key} sets no search_path. Add SET search_path = '' to it, or run ALTER FUNCTION ... SET search_path = '' in a new migration.`
            : undefined;
    if (kind === 'safe' || (routine.definer && kind !== 'extra')) return undefined;
    return `${key} sets ${formatSearchPath(routine.settings)}. Set search_path = '' and qualify every name in the body, or run ALTER FUNCTION ... SET search_path = '' in a new migration.`;
}

async function listFunctionFindings(key: string, routine: DatabaseFunction, cache: RunCache): Promise<CheckFinding[]> {
    const { volatility, trigger, definition } = routine;
    if (definition === undefined) return [];
    // A trigger function needs no volatility, and PostgreSQL takes none for a procedure.
    const isProcedure = definition.statement.fields.is_procedure === true;
    const isVolatilityMissing = !trigger && !isProcedure && volatility === undefined;
    const pathIssue = await formatSearchPathIssue(key, { routine, definition }, cache);
    return [
        ...(pathIssue === undefined
            ? []
            : [
                  {
                      file: definition.migration.path,
                      ...getPosition(definition.migration.text, definition.statement.start),
                      rule: FUNCTION_DECLARATION_RULES.searchPath,
                      fingerprint: key,
                      message: pathIssue,
                  },
              ]),
        ...(isVolatilityMissing
            ? [
                  {
                      file: definition.migration.path,
                      ...getPosition(definition.migration.text, definition.statement.start),
                      rule: FUNCTION_DECLARATION_RULES.volatility,
                      fingerprint: key,
                      message: `${key} declares no volatility. Mark it IMMUTABLE, STABLE, or VOLATILE, or run ALTER FUNCTION ... STABLE in a new migration.`,
                  },
              ]
            : []),
    ];
}

/**
Report the functions that set no safe search_path or declare no volatility, from the final state of every migration:
an ALTER FUNCTION in a new migration fixes a function that a migration already created.
*/
async function checkFunctionDeclarations(session: Session, planned: PlannedCheck): Promise<CheckFinding[]> {
    const { functions } = buildDatabaseSchema(await readParsedMigrations(session, planned), session.cache);
    const findings = await Promise.all(
        functions.entries().map(async ([key, routine]) => listFunctionFindings(key, routine, session.cache)),
    );
    return findings.flat();
}

export const FUNCTION_DECLARATIONS_CHECKS: Readonly<Record<string, MigrationCheck>> = {
    'postgres/function-declarations': {
        check: checkFunctionDeclarations,
        explanations: FUNCTION_DECLARATION_EXPLANATIONS,
        fingerprint: FUNCTION_FINGERPRINT,
    },
};
