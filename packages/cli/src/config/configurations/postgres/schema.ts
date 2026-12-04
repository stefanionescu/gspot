// foreign-key-indexes check
export const FOREIGN_KEY_INDEX_RULE = 'foreign-key-index';

// schema check
// Postgres names the privilege to call a function EXECUTE.
export const CALL_PRIVILEGE = 'execute';
// The schema of the built-in types. The grammar writes it before the SQL spellings of a type, such as `integer`.
export const BUILT_IN_SCHEMA = 'pg_catalog';
// The name that Postgres gives an index column of a CASE whose ELSE names nothing.
export const CASE_COLUMN_NAME = 'case';
export const CONSTRAINT_SUFFIXES: Readonly<Record<string, string>> = {
    CONSTR_PRIMARY: 'pkey',
    CONSTR_UNIQUE: 'key',
    CONSTR_FOREIGN: 'fkey',
};
export const DISABLED_OPTION_VALUES: ReadonlySet<string> = new Set(['false', 'off', '0']);
// The name that Postgres gives an index column of an expression that names no column, function, keyword, or type.
export const EXPRESSION_COLUMN_NAME = 'expr';
// The name that Postgres gives an index column of a keyword expression, by the node of the expression, or by the
// operation that the node holds when one node stands for several keywords.
export const EXPRESSION_KEYWORDS: Readonly<Record<string, string>> = {
    AEXPR_NULLIF: 'nullif',
    A_ArrayExpr: 'array',
    CoalesceExpr: 'coalesce',
    IS_GREATEST: 'greatest',
    IS_LEAST: 'least',
    RowExpr: 'row',
    SVFOP_CURRENT_CATALOG: 'current_catalog',
    SVFOP_CURRENT_DATE: 'current_date',
    SVFOP_CURRENT_ROLE: 'current_role',
    SVFOP_CURRENT_SCHEMA: 'current_schema',
    SVFOP_CURRENT_TIME: 'current_time',
    SVFOP_CURRENT_TIMESTAMP: 'current_timestamp',
    SVFOP_CURRENT_TIMESTAMP_N: 'current_timestamp',
    SVFOP_CURRENT_TIME_N: 'current_time',
    SVFOP_CURRENT_USER: 'current_user',
    SVFOP_LOCALTIME: 'localtime',
    SVFOP_LOCALTIMESTAMP: 'localtimestamp',
    SVFOP_LOCALTIMESTAMP_N: 'localtimestamp',
    SVFOP_LOCALTIME_N: 'localtime',
    SVFOP_SESSION_USER: 'session_user',
    SVFOP_USER: 'user',
};
export const FUNCTION_KINDS: ReadonlySet<string> = new Set(['OBJECT_FUNCTION', 'OBJECT_PROCEDURE', 'OBJECT_ROUTINE']);
// Postgres ends the name that it gives an unnamed index with this suffix.
export const INDEX_SUFFIX = 'idx';
// Postgres reserves the role name public for PUBLIC.
export const PUBLIC_ROLE = 'public';
// The name of each role that a keyword stands for, by the type that the parser gives it.
export const KEYWORD_ROLES: Readonly<Record<string, string>> = {
    ROLESPEC_CURRENT_ROLE: 'current_role',
    ROLESPEC_CURRENT_USER: 'current_user',
    ROLESPEC_PUBLIC: PUBLIC_ROLE,
    ROLESPEC_SESSION_USER: 'session_user',
};
// Postgres cuts a longer name to this many bytes.
export const MAX_NAME_BYTES = 63;
// The clauses of a policy that an ALTER POLICY sets: TO, USING, and WITH CHECK.
export const POLICY_CLAUSES = ['roles', 'qual', 'with_check'] as const;
export const PUBLIC_SCHEMA = 'public';
// The replay keeps state only for tables and views. A rename or a SET SCHEMA of one of them moves what the replay keeps
// under its old name.
export const RELATION_KINDS: ReadonlySet<string> = new Set(['OBJECT_TABLE', 'OBJECT_VIEW']);
export const SCHEMA_NAME_INDEX = -2;
export const SEARCH_PATH_SETTING = 'search_path';
export const SECURITY_INVOKER_OPTION = 'security_invoker';
export const TRIGGER_RETURN_TYPES: ReadonlySet<string> = new Set(['trigger', 'event_trigger']);
