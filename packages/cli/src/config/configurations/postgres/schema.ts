// foreign-key-indexes check
export const FOREIGN_KEY_INDEX_RULE = 'foreign-key-index';

// schema check
// Postgres names the privilege to call a function EXECUTE.
export const CALL_PRIVILEGE = 'execute';
// The schema of the built-in types. The grammar writes it before the SQL spellings of a type, such as `integer`.
export const BUILT_IN_SCHEMA = 'pg_catalog';
export const CONSTRAINT_SUFFIXES: Readonly<Record<string, string>> = {
    CONSTR_PRIMARY: 'pkey',
    CONSTR_UNIQUE: 'key',
    CONSTR_FOREIGN: 'fkey',
};
export const DISABLED_OPTION_VALUES: ReadonlySet<string> = new Set(['false', 'off', '0']);
export const FUNCTION_KINDS: ReadonlySet<string> = new Set(['OBJECT_FUNCTION', 'OBJECT_PROCEDURE', 'OBJECT_ROUTINE']);
// Postgres cuts a longer name to this many bytes.
export const MAX_NAME_BYTES = 63;
// The clauses of a policy that an ALTER POLICY sets: TO, USING, and WITH CHECK.
export const POLICY_CLAUSES = ['roles', 'qual', 'with_check'] as const;
export const POLICY_SCHEMA_INDEX = -3;
export const PUBLIC_SCHEMA = 'public';
// The replay keeps state only for tables and views. A rename or a SET SCHEMA of one of them moves what the replay keeps
// under its old name.
export const RELATION_KINDS: ReadonlySet<string> = new Set(['OBJECT_TABLE', 'OBJECT_VIEW']);
export const SCHEMA_NAME_INDEX = -2;
export const SEARCH_PATH_SETTING = 'search_path';
export const SECURITY_INVOKER_OPTION = 'security_invoker';
export const TRIGGER_RETURN_TYPES: ReadonlySet<string> = new Set(['trigger', 'event_trigger']);
