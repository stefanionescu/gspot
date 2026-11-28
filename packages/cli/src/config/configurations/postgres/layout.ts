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
