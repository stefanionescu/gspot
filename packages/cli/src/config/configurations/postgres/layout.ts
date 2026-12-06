import type { RuleExplanations } from '#cli/types/tools.ts';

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
export const COMMENT_LAYOUT_EXPLANATIONS = {
    [COMMENT_LAYOUT_RULES.width]: {
        description:
            'A comment line of a migration fits within `postgres.comment_width`, or the print width of SQL files without it. A `--` line inside a string, such as the text of `COMMENT ON`, a cron command, or a string of a function body, is no comment, and the rules of this check leave it as it is.',
        why: 'Comments that wrap at one width read as prose, in an editor and in a diff.',
        fix: 'Run `gspot check --fix`, which refills the paragraph of the long line. A label line such as `-- Purpose:` or `-- note:`, a list item, an empty comment line, and a banner each end a paragraph, and the lines of a list item hang under its text.',
        example: 'A `--` line of 130 characters at a comment width of 120 reports `comment-width`.',
    },
    [COMMENT_LAYOUT_RULES.empty]: {
        description: 'A comment block holds no bare `--` line between two comment lines.',
        why: 'An empty comment line adds height without text; a blank line or a label line separates the parts of a note.',
        fix: 'Run `gspot check --fix`, which deletes the line.',
        example: '`-- One.\n--\n-- Two.` reports `empty-comment-line`.',
    },
    [COMMENT_LAYOUT_RULES.spacing]: {
        description:
            'A blank line stands before a comment block that follows a line of code, between two statements. A comment inside a statement, as between the columns of a table or the rows of `VALUES`, explains its next part and takes none, and so does a comment in a function body. A line of a block comment counts as a comment, not as code.',
        why: 'The blank line shows that the comment opens the next group of statements, instead of closing the one above.',
        fix: 'Run `gspot check --fix`, which inserts the blank line.',
        example: '`GRANT SELECT ON TABLE app.items TO reader;\n-- Writers.` reports `comment-spacing`.',
    },
    [COMMENT_LAYOUT_RULES.space]: {
        description:
            'One space stands between `--` and the text of a comment. More spaces may indent the text, and a bare `--` and a banner line need none.',
        why: 'One form of the marker keeps the comments alike, and a refill writes each line with one space.',
        fix: 'Run `gspot check --fix`, which writes one space in place of no space, or of a tab and the white space after it.',
        example: '`--Writers.` reports `comment-space`. Write `-- Writers.`.',
    },
} as const satisfies RuleExplanations;
// A banner line of `=` signs, and a line that draws a rule with another repeated sign, such as `----------`, are no
// text: they keep their form.
export const COMMENT_RULER = /^--[ \t]*(?:=+|[-*~#]{3,})[ \t]*$/u;
export const LIST_MARKER = /^(?:[-*]|\d+\.) /u;
export const POSTGRES_COMMENT_LINE = /^([ \t]*)--(.*)$/u;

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
export const GRANT_ORDER_EXPLANATIONS = {
    [GRANT_ORDER_RULES.order]: {
        description:
            'The Grants section holds schema grants and default privileges first, then table grants, then function revokes, then function grants.',
        why: 'The same order in every migration lets a reader find the privileges of a schema, a table, or a function at once.',
        fix: 'Move the statement up to the other statements of its group.',
        example:
            '`GRANT EXECUTE ON FUNCTION ...` above a `REVOKE ALL ON FUNCTION ...` reports `grant-order` on the revoke.',
    },
    [GRANT_ORDER_RULES.privileges]: {
        description:
            'A table grant lists its privileges in the order SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER, and the grants on one table follow that order too.',
        why: 'A fixed order shows at a glance what each role may read and write.',
        fix: 'Reorder the privileges of the statement, or move the statement above the grant whose first privilege comes later.',
        example: '`GRANT UPDATE, SELECT ON TABLE app.items TO editor;` reports `privilege-order`.',
    },
    [GRANT_ORDER_RULES.columns]: {
        description: 'A granted column list keeps the order in which its table defines the columns.',
        why: 'The order of the table lets a reader compare the list with the table, and see which columns a role leaves out.',
        fix: 'Reorder the columns of the list to match the table.',
        example:
            '`GRANT SELECT (name, id) ON TABLE app.items` on a table that defines `id` first reports `column-order`.',
    },
    [GRANT_ORDER_RULES.length]: {
        description:
            'Each run of function revokes or function grants, the lines that no blank line or comment splits, is sorted by length, shortest first.',
        why: 'A run sorted by length reads as one block, and a missing or repeated function stands out.',
        fix: 'Sort the run by length, shortest first.',
        example: 'A `REVOKE` line below a longer `REVOKE` line of the same run reports `length-order`.',
    },
} as const satisfies RuleExplanations;
export const GRANT_RUN_MESSAGE = 'Sort this run of revokes or grants by length, shortest first.';
export const GRANTS_SECTION = 'Grants';
export const PRIVILEGE_ORDER = ['select', 'insert', 'update', 'delete', 'truncate', 'references', 'trigger'] as const;
export const PRIVILEGE_ORDER_MESSAGE =
    'Grant the privileges of a table in the order SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER.';
export const TABLE_GRANT_KINDS: ReadonlySet<string> = new Set(['OBJECT_TABLE', 'OBJECT_SEQUENCE']);

// layout fixes
// The brackets and the comma of a list. In a body, the white space beside one of them is layout that a fix may change.
export const LIST_PUNCTUATION: ReadonlySet<string> = new Set(['(', ')', ',']);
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
// The ranges of an entry of a `json_build_object` or `jsonb_build_object` call: a key and its value.
export const CALL_ENTRY_SIZE = 2;
export const COMMENT_TOKENS: ReadonlySet<string> = new Set(['line-comment', 'block-comment']);
// A call of `json_build_object` or `jsonb_build_object`, bare or in `pg_catalog`. The name in another schema names some
// other function. The name after FUNCTION or PROCEDURE, as in CREATE FUNCTION, is no call, and the group `keyword` takes
// that word.
export const JSON_BUILD_CALL =
    /(?<![.\w])(?<keyword>(?:FUNCTION|PROCEDURE)\s+)?(?:pg_catalog\.)?jsonb?_build_object\s*\(/giu;
export const LIST_JOIN_MESSAGE = 'Join this list onto one line, which fits within the print width.';
export const LIST_LAYOUT_MESSAGE = 'Put each item of this list on its own line.';
export const LIST_LAYOUT_RULE = 'list-layout';
export const LIST_LAYOUT_EXPLANATIONS = {
    [LIST_LAYOUT_RULE]: {
        description:
            'A list of granted or inserted columns, of function parameters, or of argument types stands on one line when that line fits the print width. Otherwise, it holds one item per line. The arguments of a `json_build_object` or `jsonb_build_object` call form such a list too, with a key and its value as each item. The statements and calls of a SQL or PL/pgSQL function body and of a DO block count too.',
        why: 'One form for each length keeps the migrations alike. A short list reads at a glance, and a long one shows each column, parameter, or key on its own line, where a change touches one line.',
        fix: 'Run `gspot check --fix`, which joins a list that fits. Otherwise, it puts the `(` at the end of its line and each item on its own line, one indent deeper. The `)` then starts a line, at the indent of the line that opens the list.',
        example: '`GRANT INSERT (\n    id, name, price\n) ON TABLE app.items TO editor;` reports `list-layout`.',
    },
} as const satisfies RuleExplanations;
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
// A character that masks a token, such as a string, so that the white space and the brackets in it do not count.
export const MASK_FILLER = '_';
export const OPENING_BRACKETS: ReadonlySet<string> = new Set(['(', '[']);

// sql white space
// A character of the white space that Postgres reads between tokens. Postgres reads any other white space character,
// such as U+00A0, as part of a name.
export const SQL_SPACE = /[ \t\n\r\f\v]/u;
export const SQL_SPACE_RUN = new RegExp(`${SQL_SPACE.source}+`, 'gu');

// statement runs
export const RUN_GAP = /^;[ \t]*\r?\n[ \t]*$/u;
// The text that moves with a member of a run: its semicolon, and a line comment after it on its line.
export const RUN_TAIL = /^;(?:[ \t]*--[^\r\n]*)?/u;
