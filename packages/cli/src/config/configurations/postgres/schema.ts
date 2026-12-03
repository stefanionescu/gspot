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
// The kinds of relation that share one namespace: a rename or a SET SCHEMA of any of them moves what the replay keeps
// under its name.
export const RELATION_KINDS: ReadonlySet<string> = new Set([
    'OBJECT_FOREIGN_TABLE',
    'OBJECT_MATVIEW',
    'OBJECT_SEQUENCE',
    'OBJECT_TABLE',
    'OBJECT_VIEW',
]);
export const SCHEMA_NAME_INDEX = -2;
// The kinds of GRANT that a REVOKE on all objects of one kind in a schema ends. ALL ROUTINES holds the functions and the
// procedures, and a GRANT ON ROUTINE names either.
export const SCHEMA_REVOKE_KINDS: Readonly<Record<string, ReadonlySet<string>>> = {
    OBJECT_FUNCTION: new Set(['OBJECT_FUNCTION', 'OBJECT_ROUTINE']),
    OBJECT_PROCEDURE: new Set(['OBJECT_PROCEDURE', 'OBJECT_ROUTINE']),
    OBJECT_ROUTINE: new Set(['OBJECT_FUNCTION', 'OBJECT_PROCEDURE', 'OBJECT_ROUTINE']),
    OBJECT_SEQUENCE: new Set(['OBJECT_SEQUENCE']),
    OBJECT_TABLE: new Set(['OBJECT_TABLE']),
};
export const SEARCH_PATH_SETTING = 'search_path';
export const SECURITY_INVOKER_OPTION = 'security_invoker';
// A column of a serial type owns a sequence, as an identity column does.
export const SERIAL_TYPES: ReadonlySet<string> = new Set([
    'bigserial',
    'serial',
    'serial2',
    'serial4',
    'serial8',
    'smallserial',
]);
export const TRIGGER_RETURN_TYPES: ReadonlySet<string> = new Set(['trigger', 'event_trigger']);
// The kinds of DROP that drop a type. A domain is a type.
export const TYPE_KINDS: ReadonlySet<string> = new Set(['OBJECT_DOMAIN', 'OBJECT_TYPE']);
