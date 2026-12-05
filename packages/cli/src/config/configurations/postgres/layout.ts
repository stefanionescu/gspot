// comment-layout check
// The white space between `--` and the text of a comment: one space, after which more spaces indent the text, or a tab
// with the white space after it, which comment-space writes as one space.
export const COMMENT_GAP = /^(?: |\t[ \t]*)/u;
// A label line, such as `-- Purpose:` or `-- note:`, starts a paragraph of its own.
export const COMMENT_LABEL = /^\p{L}[\p{L}\p{N}_-]*:(?:\s|$)/u;
export const COMMENT_LAYOUT_MESSAGES = {
    empty: 'Delete this empty comment line.',
    space: 'Put one space after `--`.',
    spacing: 'Put a blank line before this comment, which follows a line of code.',
    width: 'Refill this comment paragraph to fit within the comment width.',
} as const;
export const COMMENT_LAYOUT_RULES = {
    empty: 'empty-comment-line',
    space: 'comment-space',
    spacing: 'comment-spacing',
    width: 'comment-width',
} as const;
export const COMMENT_LINE = /^([ \t]*)--(.*)$/u;
// A banner line of `=` signs, and a line that draws a rule with another repeated sign, such as `----------`, are no
// text: they keep their form.
export const COMMENT_RULER = /^--[ \t]*(?:=+|[-*~#]{3,})[ \t]*$/u;
export const LIST_MARKER = /^(?:[-*]|\d+\.) /u;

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
export const GRANT_RUN_MESSAGE = 'Sort this run of revokes or grants by length, shortest first.';
export const GRANTS_SECTION = 'Grants';
export const PRIVILEGE_ORDER = ['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'] as const;
export const PRIVILEGE_ORDER_MESSAGE =
    'Grant the privileges of a table in the order SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER.';
export const TABLE_GRANT_KINDS: ReadonlySet<string> = new Set(['OBJECT_TABLE', 'OBJECT_SEQUENCE']);
export const WHITESPACE_RUN = /\s+/gu;

// layout fixes
// A line feed without a carriage return before it. A file that holds one does not end every line with CRLF.
export const LONE_LINE_FEED = /(?<!\r)\n/u;
// A parse tree keeps these positions, which a layout fix moves without changing what a statement does.
export const POSITION_KEYS: ReadonlySet<string> = new Set([
    'list_end',
    'list_start',
    'location',
    'name_location',
    'rexpr_list_end',
    'rexpr_list_start',
    'stmt_len',
    'stmt_location',
]);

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

// masked text
export const BRACKET_SPACING = /[()[\]]|\s+/gu;
// Square brackets, such as those of an ARRAY, nest like parentheses.
export const CLOSING_BRACKETS: ReadonlySet<string> = new Set([')', ']']);
export const OPENING_BRACKETS: ReadonlySet<string> = new Set(['(', '[']);
// A character that covers a token, such as a string, so that the white space and the brackets in it do not count.
export const TOKEN_COVER = '_';

// statement runs
// Two statements of a run have only their semicolon and a line break between them.
export const RUN_GAP = /^;[ \t]*\r?\n[ \t]*$/u;

// statement-layout check
// A CASE nests the words up to its END, so that an AND or OR inside it joins no condition of a CHECK.
export const CASE_DEPTHS: Readonly<Record<string, number>> = { CASE: 1, END: -1 };
export const CHECK_LAYOUT_MESSAGES = {
    broken: 'Put each condition of this CHECK on its own line, one step deeper, with AND or OR first.',
    joined: 'Write this CHECK on one line, which fits within the print width.',
} as const;
export const CHECK_OPEN = /\bCHECK\s*\(/giu;
export const CHECK_STATEMENTS: ReadonlySet<string> = new Set([
    'AlterDomainStmt',
    'AlterTableStmt',
    'CreateDomainStmt',
    'CreateStmt',
]);
export const CLAUSE_WORD = /[a-z_][\w$]*/giu;
// The words that join the conditions of a CHECK, BETWEEN, whose AND joins no condition, and the words of CASE_DEPTHS.
export const CONDITION_WORD = /\b(?:AND|OR|BETWEEN|CASE|END)\b/giu;
export const GRANT_LAYOUT_MESSAGES = {
    broken: 'Start each privilege of this grant on its own line, flush left, with ON and the roles on the last line.',
    joined: 'Write this grant on one line, which fits within the print width.',
} as const;
export const GRANT_TARGET_MESSAGE = 'Write one statement for each object of this grant.';
export const GRANT_ON = /\bON\b/iu;
export const GRANTEE_START = /\b(?:TO|FROM)\b/iu;
export const TOP_COMMA = /,\s*/gu;
// Two rows of VALUES have a comma and white space between them.
export const ROW_GAP = /^\s*,\s*$/u;
export const VALUES_LAYOUT_MESSAGE =
    'Start VALUES on its own line, with one row per line flush left, and break a long row one value per line.';
export const VALUES_WORD = /\bVALUES\b/iu;
const POLICY_LAYOUT_MESSAGE =
    'Put each clause of this policy on its own line, flush left, with FOR and TO on one line.';
export const STATEMENT_COMMENT_MESSAGE =
    'Move this comment above the statement, so that gspot can lay the statement out.';
export const STATEMENT_LAYOUT_RULES = {
    check: 'check-layout',
    comment: 'statement-comment',
    grantLayout: 'grant-layout',
    grantTarget: 'grant-object',
    policy: 'policy-layout',
    trigger: 'trigger-layout',
    values: 'values-layout',
} as const;
const TRIGGER_LAYOUT_MESSAGE = 'Put each clause of this trigger on its own line, flush left.';
// The words that start a clause on its own line, with the group of each. A word of the group of the clause before it
// continues that clause, as TO continues FOR in a policy, and INITIALLY continues DEFERRABLE in a trigger.
export const STATEMENT_CLAUSES: Readonly<
    Record<string, { rule: string; message: string; starters: Readonly<Record<string, string>> }>
> = {
    CreatePolicyStmt: {
        rule: STATEMENT_LAYOUT_RULES.policy,
        message: POLICY_LAYOUT_MESSAGE,
        starters: { AS: 'as', FOR: 'target', TO: 'target', USING: 'using', WITH: 'check' },
    },
    CreateTrigStmt: {
        rule: STATEMENT_LAYOUT_RULES.trigger,
        message: TRIGGER_LAYOUT_MESSAGE,
        starters: {
            AFTER: 'timing',
            BEFORE: 'timing',
            DEFERRABLE: 'deferral',
            EXECUTE: 'execute',
            FOR: 'level',
            FROM: 'from',
            INITIALLY: 'deferral',
            INSTEAD: 'timing',
            NOT: 'deferral',
            REFERENCING: 'referencing',
            WHEN: 'when',
        },
    },
};
