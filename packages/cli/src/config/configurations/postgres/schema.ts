import type { TransactionStmt } from '@pgsql/types';
import type { RuleExplanations } from '#cli/types/tools.ts';
import { STALE_IGNORE_RULE, STALE_IGNORE_EXPLANATION } from '#cli/config/engine.ts';

// built-in names
export const BUILT_IN_RELATIONS: ReadonlySet<string> = new Set([
    'pg_attribute',
    'pg_authid',
    'pg_class',
    'pg_constraint',
    'pg_database',
    'pg_depend',
    'pg_enum',
    'pg_extension',
    'pg_index',
    'pg_indexes',
    'pg_locks',
    'pg_namespace',
    'pg_policies',
    'pg_policy',
    'pg_proc',
    'pg_roles',
    'pg_settings',
    'pg_stat_activity',
    'pg_stat_user_functions',
    'pg_stat_user_tables',
    'pg_stat_xact_user_functions',
    'pg_stat_xact_user_tables',
    'pg_tables',
    'pg_timezone_names',
    'pg_trigger',
    'pg_type',
    'pg_views',
]);
export const BUILT_IN_SCHEMAS: ReadonlySet<string> = new Set(['public', 'information_schema', 'pg_catalog', 'pg_temp']);
export const BUILT_IN_TYPES: ReadonlySet<string> = new Set([
    'aclitem',
    'any',
    'anyarray',
    'anycompatible',
    'anycompatiblearray',
    'anycompatiblemultirange',
    'anycompatiblenonarray',
    'anycompatiblerange',
    'anyelement',
    'anyenum',
    'anymultirange',
    'anynonarray',
    'anyrange',
    'bigserial',
    'bit',
    'bool',
    'boolean',
    'box',
    'bpchar',
    'bytea',
    'char',
    'cidr',
    'circle',
    'date',
    'datemultirange',
    'daterange',
    'decimal',
    'event_trigger',
    'float4',
    'float8',
    'inet',
    'int2',
    'int2vector',
    'int4',
    'int4multirange',
    'int4range',
    'int8',
    'int8multirange',
    'int8range',
    'interval',
    'json',
    'jsonb',
    'jsonpath',
    'line',
    'lseg',
    'macaddr',
    'money',
    'name',
    'numeric',
    'nummultirange',
    'numrange',
    'oid',
    'path',
    'pg_lsn',
    'point',
    'polygon',
    'record',
    'refcursor',
    'regclass',
    'regcollation',
    'regconfig',
    'regdictionary',
    'regnamespace',
    'regoper',
    'regoperator',
    'regproc',
    'regprocedure',
    'regrole',
    'regtype',
    'serial',
    'serial4',
    'serial8',
    'smallserial',
    'text',
    'time',
    'timestamp',
    'timestamptz',
    'timetz',
    'trigger',
    'tsmultirange',
    'tsquery',
    'tsrange',
    'tstzmultirange',
    'tstzrange',
    'tsvector',
    'uuid',
    'varbit',
    'varchar',
    'void',
    'xid',
    'xml',
]);

// foreign-key-indexes check
// The fingerprint of a foreign key finding: the schema and table of the key, then its columns in parentheses.
export const FOREIGN_KEY_FINGERPRINT = /^[^().]+\.[^()]+\([^()]+\)$/u;
export const FOREIGN_KEY_INDEX_RULE = 'foreign-key-index';
export const FOREIGN_KEY_INDEX_EXPLANATIONS = {
    [FOREIGN_KEY_INDEX_RULE]: {
        description:
            'A full index must start with all foreign key columns in any order. A primary or unique key made only of those columns also qualifies.',
        why: 'A parent update or delete looks up child rows. A partial index covers only rows that meet its condition. Gspot requires an index that covers every row.',
        fix: 'Add a full index in a new migration. If you verified the lookup with PostgreSQL, you can record an exception for this foreign key with the query plan as the reason.',
        example:
            'A foreign key on `orders.customer_id` with no full index that starts with `customer_id` reports `foreign-key-index`.',
    },
    [STALE_IGNORE_RULE]: STALE_IGNORE_EXPLANATION,
} as const satisfies RuleExplanations;

// schema check
export const AMBIGUOUS_ROUTINE_RULE = 'ambiguous-routine';
// The schema of the built-in types. The grammar writes it before the SQL spellings of a type, such as `integer`.
export const BUILT_IN_SCHEMA = 'pg_catalog';
// PostgreSQL names the privilege to call a function EXECUTE.
export const CALL_PRIVILEGE = 'execute';
// The name that PostgreSQL gives an index column of a CASE whose ELSE names nothing.
export const CASE_COLUMN_NAME = 'case';
export const CONSTRAINT_SUFFIXES: Readonly<Record<string, string>> = {
    CONSTR_PRIMARY: 'pkey',
    CONSTR_UNIQUE: 'key',
    CONSTR_EXCLUSION: 'excl',
    CONSTR_FOREIGN: 'fkey',
    CONSTR_CHECK: 'check',
};
// PostgreSQL ends the name that it gives an unnamed index with this suffix.
export const DEFAULT_INDEX_SUFFIX = 'idx';
export const DISABLED_OPTION_VALUES: ReadonlySet<string> = new Set(['false', 'off', '0']);
// The name that PostgreSQL gives an index column of an expression that names no column, function, keyword, or type.
export const EXPRESSION_COLUMN_NAME = 'expr';
// The name that PostgreSQL gives an index column of a keyword expression, by the node of the expression, or by the
// operation that the node holds when one node stands for several keywords.
export const EXPRESSION_KEYWORDS: Readonly<Record<string, string>> = {
    AEXPR_NULLIF: 'nullif',
    A_ArrayExpr: 'array',
    CoalesceExpr: 'coalesce',
    IS_GREATEST: 'greatest',
    IS_LEAST: 'least',
    RowExpr: 'row',
};
// PostgreSQL reserves the role name public for PUBLIC.
export const PUBLIC_ROLE = 'public';
// The name of each role that a keyword stands for, by the type that the parser gives it.
export const KEYWORD_ROLES: Readonly<Record<string, string>> = {
    ROLESPEC_CURRENT_ROLE: 'current_role',
    ROLESPEC_CURRENT_USER: 'current_user',
    ROLESPEC_PUBLIC: PUBLIC_ROLE,
    ROLESPEC_SESSION_USER: 'session_user',
};
// The replay keeps state only for keys: a primary or unique key indexes its columns, and a foreign key needs an index.
export const KEY_CONSTRAINT_KINDS: ReadonlySet<string> = new Set(['CONSTR_FOREIGN', 'CONSTR_PRIMARY', 'CONSTR_UNIQUE']);
// PostgreSQL cuts a longer name to this many bytes.
export const MAX_NAME_BYTES = 63;
export const PUBLIC_SCHEMA = 'public';
// The replay keeps state only for tables and views. A rename or a SET SCHEMA of one of them moves what the replay keeps
// under its old name.
export const RELATION_KINDS: ReadonlySet<string> = new Set(['OBJECT_TABLE', 'OBJECT_VIEW']);
export const ROUTINE_KINDS: ReadonlyMap<string, 'function' | 'procedure' | 'routine'> = new Map([
    ['OBJECT_FUNCTION', 'function'],
    ['OBJECT_PROCEDURE', 'procedure'],
    ['OBJECT_ROUTINE', 'routine'],
]);
export const ROUTINE_TARGETS: ReadonlySet<string> = new Set(ROUTINE_KINDS.values());
export const SCHEMA_NAME_INDEX = -2;
export const SEARCH_PATH_SETTING = 'search_path';
export const SECURITY_INVOKER_OPTION = 'security_invoker';
export const TRANSACTION_ENDS: ReadonlySet<TransactionStmt['kind']> = new Set([
    'TRANS_STMT_COMMIT',
    'TRANS_STMT_ROLLBACK',
]);
export const TRANSACTION_STARTS: ReadonlySet<TransactionStmt['kind']> = new Set([
    'TRANS_STMT_BEGIN',
    'TRANS_STMT_START',
]);
export const TRIGGER_RETURN_TYPES: ReadonlySet<string> = new Set(['trigger', 'event_trigger']);

// constraint-names check
export const CONSTRAINT_NAME_RULE = 'constraint-name';
export const INDEX_NAME_RULE = 'index-name';
export const CONSTRAINT_NAME_EXPLANATIONS = {
    [CONSTRAINT_NAME_RULE]: {
        description: `A constraint carries a name made of its table without the schema, what it covers, and the suffix of its kind: \`<table>_<subject>_<suffix>\`. The suffix is \`key\` for \`UNIQUE\`, \`excl\` for \`EXCLUDE\`, \`fkey\` for \`FOREIGN KEY\`, and \`check\` for \`CHECK\`. The name of a primary key is \`<table>_pkey\`. A key that \`USING INDEX\` adds without a name takes the name of its index. PostgreSQL cuts a name to ${MAX_NAME_BYTES} bytes, and a longer name fits when the part that PostgreSQL keeps starts with \`<table>_\`, or for a primary key, equals \`<table>_pkey\` cut the same way.`,
        why: 'PostgreSQL names the broken constraint in the error of a write, and a migration drops a constraint by its name. A name built from the table, what it covers, and its kind tells a reader which rule a row broke.',
        fix: 'Name the constraint with `CONSTRAINT <name>` in the statement that creates it.',
        example:
            '`CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES app.customers (id)` in `CREATE TABLE app.orders` reports `constraint-name`. Name it `orders_customer_id_fkey`.',
    },
    [INDEX_NAME_RULE]: {
        description: `An index carries a name made of its table without the schema, what it covers, and \`index\`: \`<table>_<subject>_index\`. A unique index ends in \`key\`, as a unique constraint does: \`<table>_<subject>_key\`. PostgreSQL cuts a name to ${MAX_NAME_BYTES} bytes, and a longer name fits when the part that PostgreSQL keeps starts with \`<table>_\`.`,
        why: 'A migration drops or rebuilds an index by its name, and a query plan names each index it reads. A name built from the table and what it covers tells a reader which index a plan uses, and `key` marks an index that refuses duplicates.',
        fix: 'Name the index in the `CREATE INDEX` statement that creates it.',
        example:
            '`CREATE INDEX ON app.orders (customer_id);` reports `index-name`. Name it `orders_customer_id_index`.',
    },
} as const satisfies RuleExplanations;
// A unique index takes the suffix of a unique key instead.
export const INDEX_NAME_SUFFIX = 'index';
