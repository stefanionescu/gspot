import type { RuleExplanations } from '#cli/types/tools.ts';
import { SECTION_RULES } from '#cli/config/configurations/postgres/sections.ts';

import {
    LIST_LAYOUT_RULE,
    GRANT_ORDER_RULES,
    COMMENT_LAYOUT_RULES,
    STATEMENT_LAYOUT_RULES,
} from '#cli/config/configurations/postgres/layout.ts';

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

export const LIST_LAYOUT_EXPLANATIONS = {
    [LIST_LAYOUT_RULE]: {
        description:
            'A list of granted or inserted columns, of function parameters, or of argument types stands on one line when that line fits the print width, and holds one item per line otherwise.',
        why: 'One form for each length keeps the migrations alike: a short list reads at a glance, and a long one shows each column or parameter on its own line, where a change touches one line.',
        fix: 'Run `gspot check --fix`, which joins a list that fits, and otherwise puts the `(` at the end of its line, each item on its own line one indent deeper, and the `)` on its own line.',
        example: '`GRANT INSERT (\n    id, name, price\n) ON TABLE app.items TO editor;` reports `list-layout`.',
    },
} as const satisfies RuleExplanations;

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

const SECTION_ORDER =
    'Extensions, Schema, Roles, Types, Check functions, Tables, Internal functions, Trigger functions, RPC functions, Views, Indexes, Triggers, Row Level Security, Comments, Grants, Rows, Buckets, Cron, Realtime, Data API';

export const SECTION_EXPLANATIONS = {
    [SECTION_RULES.banner]: {
        description:
            'Each section of a migration opens with a banner: a line of `--` and 76 `=`, one title line, and the same line again. The title names a section in the case of the list below, with `: <topic>` after it for a topic. The titles of the file header, `Migration:` and `Purpose:`, may take any case.',
        why: 'The same banners in every migration let a reader find the tables, the functions, or the grants of any file at once.',
        fix: `Write the banner lines as \`--\`, a space, and 76 \`=\`, and title the banner with one of: ${SECTION_ORDER}.`,
        example: '`-- API functions` between two banner lines reports `section-banner`. Title it `-- RPC functions`.',
    },
    [SECTION_RULES.order]: {
        description: `The sections of a migration keep the order ${SECTION_ORDER}, and the topics of a section sit next to each other.`,
        why: 'Each section reads only what the sections above it create: indexes and policies call functions, triggers run trigger functions, and the triggers validate the rows inserted below them.',
        fix: 'Move the section, with its banner and statements, to its place in the order.',
        example: 'An Indexes section above Internal functions reports `section-order`.',
    },
    [SECTION_RULES.empty]: {
        description: 'Each section banner has at least one statement under it.',
        why: 'An empty section tells the reader to look for statements that are not there.',
        fix: 'Delete the banner, or move the statements of that section under it.',
        example: 'A Views banner followed straight by the Indexes banner reports `empty-section`.',
    },
    [SECTION_RULES.misplaced]: {
        description:
            'Each statement sits in the section of its kind, and only `SET` statements come before the first banner.',
        why: 'A statement outside its section hides from the reader who looks for it there.',
        fix: 'Move the statement under the banner of the section that the finding names.',
        example: '`CREATE INDEX` under the Tables banner reports `misplaced-statement`. Move it to Indexes.',
    },
    [SECTION_RULES.checkFunction]: {
        description:
            'A function sits above Tables, under Check functions, only when a table of the migration calls it in a check, a default, or a generated column, or when such a check function calls it.',
        why: 'Postgres needs such a function before the table, and the section tells the reader why the function comes first.',
        fix: 'Move the function to Internal functions, or call it from the table that needs it.',
        example:
            'A function under Check functions that no `CREATE TABLE` of the migration calls reports `check-function`.',
    },
    [SECTION_RULES.alteration]: {
        description: 'A migration never alters a table that it creates, except to turn on row level security.',
        why: 'One `CREATE TABLE` that holds every column and constraint shows the whole table in one place.',
        fix: 'Move the column, constraint, or default into the `CREATE TABLE` statement.',
        example:
            '`ALTER TABLE app.items ADD CONSTRAINT ...` after `CREATE TABLE app.items` reports `table-alteration`.',
    },
    [SECTION_RULES.rowSecurity]: {
        description:
            'Row Level Security turns on row level security for every table first, then holds the policies. The policies of each role keep the order in which the migration creates the tables.',
        why: 'A reader then sees at once which tables are protected, and finds the policies of a table where its creation order puts them.',
        fix: 'Move the `ENABLE ROW LEVEL SECURITY` lines above the first policy, and order the policies of each role by table.',
        example: '`ENABLE ROW LEVEL SECURITY` after a `CREATE POLICY` reports `row-security-order`.',
    },
    [SECTION_RULES.rowSecurityLength]: {
        description:
            'Each run of the `ALTER TABLE` lines of row level security, the lines that no blank line or comment splits, is sorted by length, shortest first. `ENABLE`, `DISABLE`, `FORCE`, and `NO FORCE` lines each form their own runs.',
        why: 'A run sorted by length reads as one block, and a missing or repeated table stands out.',
        fix: 'Run `gspot check --fix`, which sorts the run by length, shortest first.',
        example:
            '`ALTER TABLE app.orders ENABLE ROW LEVEL SECURITY;` above `ALTER TABLE app.items ENABLE ROW LEVEL SECURITY;` reports `row-security-length` on the second line.',
    },
} as const satisfies RuleExplanations;
