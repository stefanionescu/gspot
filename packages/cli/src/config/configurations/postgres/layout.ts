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
export const LIST_LAYOUT_EXPLANATIONS = {
    [LIST_LAYOUT_RULE]: {
        description:
            'A list of granted or inserted columns, of function parameters, or of argument types stands on one line when that line fits the print width, and holds one item per line otherwise.',
        why: 'One form for each length keeps the migrations alike: a short list reads at a glance, and a long one shows each column or parameter on its own line, where a change touches one line.',
        fix: 'Run `gspot check --fix`, which joins a list that fits, and otherwise puts the `(` at the end of its line, each item on its own line one indent deeper, and the `)` on its own line.',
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

// statement runs
export const RUN_GAP = /^;[ \t]*\r?\n[ \t]*$/u;
// The text that moves with a member of a run: its semicolon, and a line comment after it on its line.
export const RUN_TAIL = /^;(?:[ \t]*--[^\r\n]*)?/u;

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
// The words that join the conditions of a CHECK, BETWEEN, whose AND joins no condition, and the words of CASE_DEPTHS.
export const CONDITION_WORD = /\b(?:AND|OR|BETWEEN|CASE|END)\b/giu;
export const GRANT_LAYOUT_MESSAGES = {
    broken: 'Start each privilege of this grant on its own line, flush left, with ON and the roles on the last line.',
    joined: 'Write this grant on one line, which fits within the print width.',
} as const;
export const GRANT_ON = /\bON\b/iu;
export const GRANT_TARGET_MESSAGE = 'Write one statement for each object of this grant.';
export const GRANTEE_START = /\b(?:TO|FROM)\b/iu;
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
export const STATEMENT_LAYOUT_EXPLANATIONS = {
    [STATEMENT_LAYOUT_RULES.trigger]: {
        description:
            'A trigger puts each clause on its own line, flush left: the name, the timing and events with `ON` and the table, then `FROM`, the deferral, `REFERENCING`, `FOR EACH ROW`, `WHEN`, and `EXECUTE FUNCTION`.',
        why: 'One clause per line shows when a trigger fires and what it runs at a glance, and SQLFluff refuses the clause lines indented.',
        fix: 'Run `gspot check --fix`, which puts each clause on its own line at the indent of the statement. A trigger that holds a comment keeps its layout, and `statement-comment` reports the comment.',
        example:
            '`CREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items FOR EACH ROW EXECUTE FUNCTION app.touch();` reports `trigger-layout`.',
    },
    [STATEMENT_LAYOUT_RULES.policy]: {
        description:
            'A policy puts each clause on its own line, flush left: `CREATE POLICY` with `ON` and the table, then `AS`, `FOR` and `TO` on one line, `USING`, and `WITH CHECK`.',
        why: 'One clause per line shows who a policy serves and what it checks at a glance, and a change to one expression touches its own lines.',
        fix: 'Run `gspot check --fix`, which puts each clause on its own line at the indent of the statement, and keeps the lines inside its brackets. A policy that holds a comment keeps its layout, and `statement-comment` reports the comment.',
        example:
            '`CREATE POLICY reader_can_read_items ON app.items FOR SELECT TO reader USING (true);` reports `policy-layout`.',
    },
    [STATEMENT_LAYOUT_RULES.comment]: {
        description:
            'A trigger, a policy, or a grant holds no comment between its first and its last word. A statement with a string that spans lines keeps its layout and draws no finding.',
        why: 'The fix moves the clauses of a statement and cannot tell which clause a comment belongs to, so it leaves a statement with a comment as it is.',
        fix: 'Move the comment above the statement, then run `gspot check --fix` to lay the statement out.',
        example:
            '`CREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items -- Keeps updated_at.\nFOR EACH ROW EXECUTE FUNCTION app.touch();` reports `statement-comment`.',
    },
    [STATEMENT_LAYOUT_RULES.grantTarget]: {
        description: 'A grant or a revoke names one object, so a grant on two tables becomes two grants.',
        why: 'One object per statement lets `postgres/grant-order` sort the grants, and a change to the privileges of one object touches one line.',
        fix: 'Run `gspot check --fix`, which writes one statement for each object, with the same privileges and roles.',
        example: '`GRANT SELECT ON TABLE app.items, app.orders TO reader;` reports `grant-object`.',
    },
    [STATEMENT_LAYOUT_RULES.grantLayout]: {
        description:
            'A grant stands on one line when it fits the print width. Otherwise each privilege starts its own line, flush left, and `ON` with the roles starts the last line.',
        why: 'One form for each length keeps the Grants section alike, and a long grant shows each privilege on its own line.',
        fix: 'Run `gspot check --fix`, which joins a grant that fits and breaks one that does not. `postgres/list-layout` lays out the column lists inside.',
        example:
            '`GRANT SELECT\n    ON TABLE app.items\n    TO reader;` reports `grant-layout`, as it fits on one line.',
    },
    [STATEMENT_LAYOUT_RULES.check]: {
        description:
            'A `CHECK` stands on one line when that line fits the print width. Otherwise `CHECK (` ends its line, each condition takes a line one step deeper with `AND` or `OR` first, and `)` returns to the indent of the opening line.',
        why: 'A short check reads at a glance, and a long one shows each condition on its own line, where a change touches one line.',
        fix: 'Run `gspot check --fix`. The `AND` of a `BETWEEN`, and each `AND` or `OR` inside a `CASE`, stay in their condition, and a `CHECK` that holds a comment keeps its layout.',
        example: '`CHECK (\n    price > 0\n    AND price < 1000\n)` reports `check-layout`, as it fits on one line.',
    },
    [STATEMENT_LAYOUT_RULES.values]: {
        description:
            'The `VALUES` of an `INSERT` start their own line. One row stays beside `VALUES`; several rows take a line each, flush left. A row past the print width puts each value on its own line, one step deeper.',
        why: 'One row per line shows each inserted row at a glance, and SQLFluff refuses the rows indented.',
        fix: 'Run `gspot check --fix`. An `INSERT` whose values hold a comment, or a value that spans lines, keeps its layout.',
        example: "`INSERT INTO app.items (id, name) VALUES (1, 'one'), (2, 'two');` reports `values-layout`.",
    },
} as const satisfies RuleExplanations;
export const TOP_COMMA = /,\s*/gu;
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
export const VALUES_LAYOUT_MESSAGE =
    'Start VALUES on its own line, with one row per line flush left, and break a long row one value per line.';
export const VALUES_WORD = /\bVALUES\b/iu;
