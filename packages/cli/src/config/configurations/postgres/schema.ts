import type { RuleExplanations } from '#cli/types/tools.ts';

// foreign-key-indexes check
export const FOREIGN_KEY_INDEX_RULE = 'foreign-key-index';
export const FOREIGN_KEY_INDEX_EXPLANATIONS = {
    [FOREIGN_KEY_INDEX_RULE]: {
        description:
            'Each foreign key has an index that starts with all its columns, in any order, or a primary or unique key whose columns all belong to the foreign key.',
        why: 'Deleting or updating a parent row looks up the child rows by every column of the foreign key. Without such an index, that lookup reads the whole child table.',
        fix: 'Create an index that starts with all columns of the foreign key, in a new migration.',
        example:
            'A foreign key on `orders.customer_id` with no index that starts with `customer_id` reports `foreign-key-index`.',
    },
} as const satisfies RuleExplanations;

// schema check
// The schema of the built-in types. The grammar writes it before the SQL spellings of a type, such as `integer`.
export const BUILT_IN_SCHEMA = 'pg_catalog';
// Postgres names the privilege to call a function EXECUTE.
export const CALL_PRIVILEGE = 'execute';
// The name that Postgres gives an index column of a CASE whose ELSE names nothing.
export const CASE_COLUMN_NAME = 'case';
export const CONSTRAINT_SUFFIXES: Readonly<Record<string, string>> = {
    CONSTR_PRIMARY: 'pkey',
    CONSTR_UNIQUE: 'key',
    CONSTR_FOREIGN: 'fkey',
};
// Postgres ends the name that it gives an unnamed index with this suffix.
export const DEFAULT_INDEX_SUFFIX = 'idx';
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
};
export const FUNCTION_KINDS: ReadonlySet<string> = new Set(['OBJECT_FUNCTION', 'OBJECT_PROCEDURE', 'OBJECT_ROUTINE']);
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
export const PUBLIC_SCHEMA = 'public';
// The replay keeps state only for tables and views. A rename or a SET SCHEMA of one of them moves what the replay keeps
// under its old name.
export const RELATION_KINDS: ReadonlySet<string> = new Set(['OBJECT_TABLE', 'OBJECT_VIEW']);
export const SCHEMA_NAME_INDEX = -2;
export const SEARCH_PATH_SETTING = 'search_path';
export const SECURITY_INVOKER_OPTION = 'security_invoker';
export const TRIGGER_RETURN_TYPES: ReadonlySet<string> = new Set(['trigger', 'event_trigger']);
