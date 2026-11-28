// definer-search-path check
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

// edited-migrations check
export const DRIFT_GUARD_MESSAGE =
    '`IF NOT EXISTS` hides schema drift. Use it only on `CREATE INDEX CONCURRENTLY`, which cannot run in a transaction.';
export const DRIFT_GUARD_RULE = 'drift-guard';
export const FROZEN_EDIT_MESSAGE =
    'This migration differs from its committed text. Restore it and write a new migration.';
export const FROZEN_RULE = 'frozen';

// foreign-key-indexes check
export const FOREIGN_KEY_INDEX_RULE = 'foreign-key-index';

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
export const FUNCTION_SHAPE_RULES = {
    immediateReturn: 'immediate-return',
    copiedParameter: 'copied-parameter',
    literalVariable: 'literal-variable',
    unusedVariable: 'unused-variable',
    unusedParameter: 'unused-parameter',
    lostError: 'lost-error',
} as const;
export const LITERAL_PATTERNS = [/^[+-]?\d+(?:\.\d+)?$/u, /^E?'(?:[^']|'')*'$/iu, /^(?:true|false|null)$/iu] as const;
export const LOST_ERROR_MESSAGE =
    'This WHEN OTHERS handler drops the error. Re-raise it, or put SQLERRM and SQLSTATE in what it logs or returns.';
export const OTHERS_CONDITION = 'others';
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

// generated config
export const SQUAWK_ALL_LEVEL_ON = ['require-table-schema'] as const;

// grant-order check
// The groups of the Grants section, in their order.
export const GRANT_GROUPS = ['schema grant', 'table grant', 'function revoke', 'function grant'] as const;
// The group of a grant on each kind of object other than a function.
export const GRANT_KIND_GROUPS: Readonly<Record<string, (typeof GRANT_GROUPS)[number]>> = {
    OBJECT_SCHEMA: 'schema grant',
    OBJECT_TABLE: 'table grant',
    OBJECT_SEQUENCE: 'table grant',
};
export const GRANT_ORDER_RULES = {
    order: 'grant-order',
    privileges: 'privilege-order',
    columns: 'column-order',
    length: 'length-order',
} as const;
export const GRANTS_SECTION = 'Grants';
export const PRIVILEGE_ORDER = ['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'] as const;
export const PRIVILEGE_ORDER_MESSAGE =
    'Grant the privileges of a table in the order SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER.';
// Two statements of a run have only their semicolon and a line break between them.
export const RUN_GAP = /^;[ \t]*\r?\n[ \t]*$/u;
export const TABLE_GRANT_KINDS: ReadonlySet<string> = new Set(['OBJECT_TABLE', 'OBJECT_SEQUENCE']);
export const WHITESPACE_RUN = /\s+/gu;

// grants check
export const GRANT_ALL_MESSAGE = 'GRANT ALL gives every privilege, present and future; name the privileges.';
export const GRANT_ALL_RULE = 'grant-all';
export const PUBLIC_CALL_RULE = 'public-execute';
export const TRIGGER_GRANT_RULE = 'trigger-execute-grant';

// layout fixes
// A parse tree keeps these positions, which a layout fix moves without changing what a statement does.
export const POSITION_KEYS: ReadonlySet<string> = new Set(['location', 'stmt_location', 'stmt_len']);

// list-layout check
export const COMMENT_TOKENS: ReadonlySet<string> = new Set(['line-comment', 'block-comment']);
export const LIST_JOIN_MESSAGE = 'Join this list onto one line, which fits within the print width.';
export const LIST_LAYOUT_MESSAGE = 'Put each item of this list on its own line.';
export const LIST_LAYOUT_RULE = 'list-layout';
// The parentheses of a statement that hold a list: every one at the top of the statement, or the first one alone.
export const LIST_PARENTHESES: Readonly<Record<string, 'all' | 'first'>> = {
    GrantStmt: 'all',
    DropStmt: 'all',
    InsertStmt: 'first',
    CreateFunctionStmt: 'first',
    AlterFunctionStmt: 'first',
    CommentStmt: 'first',
};

// migration-order check
export const MIGRATION_RULES = { version: 'version', duplicateVersion: 'duplicate-version', order: 'order' } as const;
export const MISSING_VERSION_MESSAGE = 'The file name starts with no version number.';

// migrations check
export const DOWN_MIGRATION_SUFFIX = '.down.sql';
export const MIGRATION_DOWN = /^[\t ]*--[\t ]*migrate:down\b/mu;
export const MIGRATION_SYNTAX_SKIP = 'A migration does not parse. postgres/migration-order reports where.';
export const MIGRATION_VERSION = /^V?(?<version>\d+(?:[._]\d+)*)/u;
export const PRISMA_MIGRATION_FILE = 'migration.sql';
export const SQUAWK_CHECK = 'postgres/squawk';

// policy-names check
// A policy names its action with these words, after the command it covers.
export const POLICY_ACTIONS: Readonly<Record<string, string>> = {
    select: 'read',
    insert: 'insert',
    update: 'update',
    delete: 'delete',
    all: 'manage',
};
export const POLICY_NAME_RULE = 'policy-name';
export const POLICY_NAME_VERB = '_can_';
export const POLICY_ROLE_JOINER = '_and_';
// A policy name may write a role with this word, such as `user_can_read_cards` for the authenticated role.
export const POLICY_ROLE_WORDS: Readonly<Record<string, string>> = { authenticated: 'user' };
export const POLICY_SUBJECT_PATTERN = /^[a-z\d]+(?:_[a-z\d]+)*$/u;
export const PUBLIC_ROLE = 'public';

// row-level-security check
export const IDENTITY_CALL_MESSAGE =
    'Wrap this identity call in `(select ...)`, so that the planner evaluates it once per statement.';
export const IDENTITY_FUNCTIONS: ReadonlySet<string> = new Set(['auth.uid', 'current_setting']);
export const OPEN_POLICY_MESSAGE =
    'This `USING (true)` policy has no comment. Say why the table is public or service-only.';
export const POLICY_ROLES_MESSAGE = 'This policy names no role. Add `TO` with the roles that it covers.';
export const POLICY_RULES = {
    roles: 'policy-without-roles',
    identityCall: 'per-row-identity-call',
    open: 'open-policy',
    view: 'view-without-security-invoker',
} as const;
export const ROW_SECURITY_RULE = 'row-security';
export const SECURITY_INVOKER_MESSAGE =
    'Clients can read this view, and it skips the row security of its tables. Set `security_invoker = true`.';
export const SQL_COMMENT = /--|\/\*/u;

// schema check
// Postgres names the privilege to call a function EXECUTE.
export const CALL_PRIVILEGE = 'execute';
export const CONSTRAINT_SUFFIXES: Readonly<Record<string, string>> = {
    CONSTR_PRIMARY: 'pkey',
    CONSTR_UNIQUE: 'key',
    CONSTR_FOREIGN: 'fkey',
};
export const DISABLED_OPTION_VALUES: ReadonlySet<string> = new Set(['false', 'off', '0']);
export const FUNCTION_KINDS: ReadonlySet<string> = new Set(['OBJECT_FUNCTION', 'OBJECT_PROCEDURE', 'OBJECT_ROUTINE']);
export const POLICY_SCHEMA_INDEX = -3;
export const PUBLIC_SCHEMA = 'public';
export const SCHEMA_NAME_INDEX = -2;
export const SECURITY_INVOKER_OPTION = 'security_invoker';
export const TRIGGER_RETURN_TYPES: ReadonlySet<string> = new Set(['trigger', 'event_trigger']);

// sections check
export const BANNER_LINE_MESSAGE = 'Write each banner line as `--`, a space, and 76 `=`.';
export const BANNER_TITLE_MESSAGE = 'Give a section banner one title line.';
export const BUCKETS_TABLE = 'storage.buckets';
export const CHECK_FUNCTIONS_SECTION = 'Check functions';
export const COMMENT_PREFIX = /^--[ \t]?/u;
export const CRON_SCHEMA = 'cron';
export const DATA_API_CHANNEL = 'pgrst';
export const FILE_HEADER_TITLES = ['Migration:', 'Purpose:'] as const;
export const MIGRATION_SECTIONS = [
    'Extensions',
    'Schema',
    'Roles',
    'Types',
    'Check functions',
    'Tables',
    'Internal functions',
    'Trigger functions',
    'RPC functions',
    'Views',
    'Indexes',
    'Triggers',
    'Row Level Security',
    'Comments',
    'Grants',
    'Rows',
    'Buckets',
    'Cron',
    'Realtime',
    'Data API',
] as const;
export const FUNCTION_SECTIONS = [
    'Check functions',
    'Internal functions',
    'RPC functions',
] as const satisfies ReadonlyArray<(typeof MIGRATION_SECTIONS)[number]>;
// The sections that hold a statement on an object of each kind: a drop, a rename, or a move to another schema.
export const KIND_SECTIONS = {
    OBJECT_EXTENSION: ['Extensions'],
    OBJECT_SCHEMA: ['Schema'],
    OBJECT_ROLE: ['Roles'],
    OBJECT_TYPE: ['Types'],
    OBJECT_DOMAIN: ['Types'],
    OBJECT_TABLE: ['Tables'],
    OBJECT_COLUMN: ['Tables'],
    OBJECT_TABCONSTRAINT: ['Tables'],
    OBJECT_SEQUENCE: ['Tables'],
    OBJECT_FUNCTION: [...FUNCTION_SECTIONS, 'Trigger functions'],
    OBJECT_PROCEDURE: FUNCTION_SECTIONS,
    OBJECT_ROUTINE: [...FUNCTION_SECTIONS, 'Trigger functions'],
    OBJECT_VIEW: ['Views'],
    OBJECT_MATVIEW: ['Views'],
    OBJECT_INDEX: ['Indexes'],
    OBJECT_TRIGGER: ['Triggers'],
    OBJECT_EVENT_TRIGGER: ['Triggers'],
    OBJECT_POLICY: ['Row Level Security'],
    OBJECT_PUBLICATION: ['Realtime'],
} as const satisfies Readonly<Record<string, ReadonlyArray<(typeof MIGRATION_SECTIONS)[number]>>>;
// Comment lines with only a line break and indentation between them form one block.
export const LINE_BREAK_GAP = /^[ \t\r]*\n[ \t]*$/u;
export const NO_SECTIONS_MESSAGE = 'Put the statements of this migration under section banners.';
// The sections of the statements that their fields place, such as an INSERT into storage.buckets.
export const PLACED_SECTIONS = {
    buckets: ['Buckets'],
    cron: ['Cron'],
    dataApi: ['Data API'],
    roles: ['Roles'],
    rowSecurity: ['Row Level Security'],
    rows: ['Rows'],
    tables: ['Tables'],
    triggerFunctions: ['Trigger functions'],
    views: ['Views'],
} as const satisfies Readonly<Record<string, ReadonlyArray<(typeof MIGRATION_SECTIONS)[number]>>>;
export const PREAMBLE_MESSAGE =
    'Put this statement under the banner of its section. Only SET statements come before the first banner.';
export const PREAMBLE_STATEMENTS: ReadonlySet<string> = new Set(['VariableSetStmt']);
export const ROW_SECURITY_FIRST_MESSAGE = 'Enable row level security on every table before the first policy.';
export const ROW_SECURITY_SECTION = 'Row Level Security';
export const ROW_SECURITY_SUBTYPES: ReadonlySet<string> = new Set([
    'AT_EnableRowSecurity',
    'AT_DisableRowSecurity',
    'AT_ForceRowSecurity',
    'AT_NoForceRowSecurity',
]);
const SECTION_BANNER_EQUALS = 76;
export const SECTION_BANNER_LINE = `-- ${'='.repeat(SECTION_BANNER_EQUALS)}`;
// A comment line of only `=` signs, of any width, opens or closes a banner.
export const SECTION_BANNER_PATTERN = /^--[ \t]*=+[ \t]*$/u;
export const SECTION_RULES = {
    banner: 'section-banner',
    order: 'section-order',
    empty: 'empty-section',
    misplaced: 'misplaced-statement',
    checkFunction: 'check-function',
    alteration: 'table-alteration',
    rowSecurity: 'row-security-order',
} as const;
export const SECTION_TOPIC_SEPARATOR = ': ';
// The sections that hold each kind of statement whose section its kind alone decides.
export const STATEMENT_SECTIONS = {
    CreateExtensionStmt: ['Extensions'],
    AlterExtensionStmt: ['Extensions'],
    CreateSchemaStmt: ['Schema'],
    CreateRoleStmt: ['Roles'],
    AlterRoleStmt: ['Roles'],
    DropRoleStmt: ['Roles'],
    GrantRoleStmt: ['Roles'],
    CompositeTypeStmt: ['Types'],
    CreateEnumStmt: ['Types'],
    AlterEnumStmt: ['Types'],
    CreateDomainStmt: ['Types'],
    AlterDomainStmt: ['Types'],
    CreateRangeStmt: ['Types'],
    CreateStmt: ['Tables'],
    CreateSeqStmt: ['Tables'],
    AlterSeqStmt: ['Tables'],
    AlterFunctionStmt: [...FUNCTION_SECTIONS, 'Trigger functions'],
    ViewStmt: ['Views'],
    IndexStmt: ['Indexes'],
    CreateTrigStmt: ['Triggers'],
    CreateEventTrigStmt: ['Triggers'],
    CreatePolicyStmt: ['Row Level Security'],
    AlterPolicyStmt: ['Row Level Security'],
    CommentStmt: ['Comments'],
    GrantStmt: ['Grants'],
    AlterDefaultPrivilegesStmt: ['Grants'],
    AlterOwnerStmt: ['Grants'],
    CreatePublicationStmt: ['Realtime'],
    AlterPublicationStmt: ['Realtime'],
} as const satisfies Readonly<Record<string, ReadonlyArray<(typeof MIGRATION_SECTIONS)[number]>>>;
export const TABLE_ORDER_MESSAGE = 'Keep the tables of this section in the order that the migration creates them.';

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
