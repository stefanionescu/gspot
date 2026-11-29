import { PUBLIC_SCHEMA } from '#cli/config/configurations/postgres/schema.ts';

// definer-search-path check
export const COPIED_PATH_MESSAGE =
    "This SECURITY DEFINER function takes its search_path FROM CURRENT, so the session that runs the migration chooses it. Set search_path = '' and qualify every name inside it.";
export const DEFINER_SEARCH_PATH_RULE = 'definer-search-path';
export const SECURITY_DEFINER_MESSAGE =
    'This SECURITY DEFINER function sets no search_path. Set an explicit search_path so callers cannot choose the objects it accesses.';

// dynamic-sql check
export const CONCATENATION_OPERATOR = '||';
export const DYNAMIC_SQL_MESSAGE =
    'This EXECUTE builds SQL from joined text. Use format() with %I for names and %L for values, or pass values with EXECUTE ... USING.';
export const DYNAMIC_SQL_RULE = 'dynamic-sql';
export const FORMAT_FUNCTION = 'format';
export const UNQUOTED_FORMAT = '%s';

// function-declarations check
export const FUNCTION_DECLARATION_RULES = { searchPath: 'search-path', volatility: 'volatility' } as const;
// The planner inlines a set-returning SQL function only when it is STABLE or IMMUTABLE.
export const INLINED_VOLATILITIES: ReadonlySet<string> = new Set(['stable', 'immutable']);
// The planner inlines a scalar SQL function only when its SELECT holds none of these clauses.
export const SCALAR_SELECT_CLAUSES = [
    'distinctClause',
    'fromClause',
    'groupClause',
    'havingClause',
    'limitCount',
    'limitOffset',
    'sortClause',
    'valuesLists',
    'whereClause',
    'windowClause',
    'withClause',
] as const;
// The PL/pgSQL statements that end a transaction. Postgres refuses them in a procedure that has a SET clause.
export const TRANSACTION_CONTROL_KINDS: ReadonlySet<string> = new Set(['commit', 'rollback']);

// function-shape check
export const CAUGHT_ERROR_WORDS = /(?<![\w$])(?:sqlerrm|sqlstate)(?![\w$])/iu;
// The AS clause of a function in these languages names compiled code, such as an object file and a symbol, not a body.
export const COMPILED_LANGUAGES: ReadonlySet<string> = new Set(['c', 'internal']);
export const FUNCTION_SHAPE_RULES = {
    immediateReturn: 'immediate-return',
    copiedParameter: 'copied-parameter',
    literalVariable: 'literal-variable',
    unusedVariable: 'unused-variable',
    unusedParameter: 'unused-parameter',
    lostError: 'lost-error',
    quotedBody: 'quoted-body',
} as const;
export const LITERAL_PATTERNS = [/^[+-]?\d+(?:\.\d+)?$/u, /^E?'(?:[^']|'')*'$/iu, /^(?:true|false|null)$/iu] as const;
export const LOST_ERROR_MESSAGE =
    'This WHEN OTHERS handler drops the error. Re-raise it, or put SQLERRM and SQLSTATE in what it logs or returns.';
export const OTHERS_CONDITION = 'others';
export const QUOTED_BODY_MESSAGE = 'Write the body between `$$` quotes, so that gspot and SQLFluff read it.';
// PL/pgSQL gives RAISE EXCEPTION the error level 21, the one that ends the call.
export const RAISE_EXCEPTION_LEVEL = 21;
export const STRING_LITERAL_START = /^E?'/iu;
export const UNUSED_PARAMETER_PREFIX = '_';

// function-size check
export const FUNCTION_SIZE_LIMITS = [
    { limit: 'max_function_lines', rule: 'function-lines', noun: 'code lines' },
    { limit: 'max_function_statements', rule: 'function-statements', noun: 'statements' },
    { limit: 'max_block_nesting', rule: 'block-nesting', noun: 'levels of nesting' },
    { limit: 'max_function_parameters', rule: 'function-parameters', noun: 'parameters' },
] as const;
export const NESTING_STATEMENTS: ReadonlySet<string> = new Set([
    'block',
    'if',
    'case',
    'loop',
    'while',
    'fori',
    'fors',
    'forc',
    'foreach_a',
    'dynfors',
]);

// search path
export const COPIED_SEARCH_PATH = 'search_path FROM CURRENT';
// Any role that can create objects in these schemas chooses what a name in the function resolves to.
export const EXPOSED_SCHEMAS: ReadonlySet<string> = new Set([PUBLIC_SCHEMA, '$user']);
// A search_path of these schemas resolves no name outside the built-in catalog and the session's temporary objects.
export const SAFE_SCHEMAS: ReadonlySet<string> = new Set(['', 'pg_catalog', 'pg_temp']);

// trivial-functions check
// These statements name a function without calling it, so a name in them is no place that uses the function.
export const MANAGING_STATEMENTS: ReadonlySet<string> = new Set([
    'GrantStmt',
    'CommentStmt',
    'AlterFunctionStmt',
    'AlterObjectSchemaStmt',
    'AlterOwnerStmt',
    'DropStmt',
    'RenameStmt',
]);
export const TRIVIAL_FUNCTION_RULE = 'trivial-function';
