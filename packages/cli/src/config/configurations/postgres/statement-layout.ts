import type { RuleExplanations } from '#cli/types/tools.ts';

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
// Postgres stores NO ACTION for an action that a foreign key leaves out, so only the text shows that a key states both.
export const FOREIGN_KEY_ACTIONS: readonly RegExp[] = [/\bON\s+UPDATE\b/iu, /\bON\s+DELETE\b/iu];
export const FOREIGN_KEY_ACTIONS_MESSAGE = 'Write both ON UPDATE and ON DELETE for this foreign key.';
// The clauses of a function header in the order of the synopsis of CREATE FUNCTION, each by the name of its option in
// the parse tree, then AS with the body. Each SET or RESET is an option named set, and the set clauses keep their order.
export const FUNCTION_CLAUSE_ORDER: readonly string[] = [
    'returns',
    'language',
    'transform',
    'window',
    'volatility',
    'leakproof',
    'strict',
    'security',
    'parallel',
    'cost',
    'rows',
    'support',
    'set',
    'as',
];
export const FUNCTION_LAYOUT_MESSAGE =
    'Put each clause of this function on its own line, flush left, in the order of CREATE FUNCTION with the body last, and write SECURITY.';
// The words that open a clause whose node the parse tree locates after them: RETURNS before the return type, and BEGIN
// or RETURN before the first node of the SQL-standard body.
export const FUNCTION_OPENING_WORD = /(?<![\w$])(?:BEGIN|RETURNS?)(?![\w$])/giu;
export const GRANT_LAYOUT_MESSAGES = {
    broken: 'Start each privilege of this grant on its own line, flush left, with ON and the roles on the last line.',
    joined: 'Write this grant on one line, which fits within the print width.',
} as const;
export const GRANT_ON = /\bON\b/iu;
export const GRANT_TARGET_MESSAGE = 'Write one statement for each object of this grant.';
export const GRANTEE_START = /\b(?:TO|FROM)\b/iu;
const POLICY_LAYOUT_MESSAGE =
    'Put each clause of this policy on its own line, flush left, with FOR and TO on one line.';
// Where the REFERENCES clause of a foreign key ends: at the next REFERENCES, or at the comma before the next command of
// an ALTER TABLE.
export const REFERENCES_END = /,|\bREFERENCES\b/iu;
export const REFERENCES_WORD = /\bREFERENCES\b/giu;
// The clause that a fix writes into a function header without SECURITY, as Postgres runs such a function with the
// rights of its caller.
export const SECURITY_INVOKER = 'SECURITY INVOKER';
export const STATEMENT_COMMENT_MESSAGE =
    'Move this comment above the statement, so that gspot can lay the statement out.';
export const STATEMENT_LAYOUT_RULES = {
    check: 'check-layout',
    comment: 'statement-comment',
    foreignKeyActions: 'foreign-key-actions',
    function: 'function-layout',
    grantLayout: 'grant-layout',
    grantTarget: 'grant-object',
    policy: 'policy-layout',
    table: 'table-layout',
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
    [STATEMENT_LAYOUT_RULES.function]: {
        description:
            'A function or a procedure puts `CREATE` with its name and parameters on the first line. Each clause follows on its own line, flush left: `RETURNS`, `LANGUAGE`, `TRANSFORM`, `WINDOW`, the volatility, `LEAKPROOF`, `STRICT`, `SECURITY`, `PARALLEL`, `COST`, `ROWS`, `SUPPORT`, and each `SET` or `RESET` as written. The body comes last: `AS` with its string, `RETURN`, or `BEGIN ATOMIC`.',
        why: 'One clause per line, in one order, shows how a function runs at a glance. A written `SECURITY` shows whose rights the function runs with, which the default hides.',
        fix: 'Run `gspot check --fix`, which puts each clause on its own line and moves a clause after the body above it. Where `SECURITY` is missing, the fix writes `SECURITY INVOKER`, the default. A clause that spans lines, such as `RETURNS TABLE (`, keeps its lines, and `postgres/list-layout` lays out the parameters. A header that holds a comment outside its parameters and its `RETURNS TABLE` columns keeps its layout, and `statement-comment` reports the comment.',
        example:
            '`CREATE FUNCTION app.count_items() RETURNS bigint LANGUAGE sql STABLE AS $$ SELECT count(*) FROM app.items $$;` reports `function-layout`.',
    },
    [STATEMENT_LAYOUT_RULES.comment]: {
        description:
            'A trigger, a policy, a grant, or the header of a function holds no comment between its first and its last word. A comment in the parameters, the `RETURNS TABLE` columns, or the body of a function stays. A statement that holds a string over several lines elsewhere keeps its layout, and the rule reports no comment in it.',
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
    [STATEMENT_LAYOUT_RULES.table]: {
        description:
            'A `CREATE TABLE` lists its columns first, with `created_at` and `updated_at` last in that order. The table constraints follow in the order `PRIMARY KEY`, `UNIQUE`, `EXCLUDE`, `FOREIGN KEY`, then `CHECK`. A column definition holds no `PRIMARY KEY`, `UNIQUE`, `REFERENCES`, or `CHECK`, and the `REFERENCES` of a foreign key starts its own line at the indent of its constraint.',
        why: 'One order puts the columns, keys, and checks of every table in the same place. `REFERENCES` on its own line shows the table that a key points to.',
        fix: 'Move the columns and constraints by hand, as a fix that moves a column changes the order of the columns in the table. `gspot check --fix` starts the `REFERENCES` of each foreign key on its own line.',
        example:
            '`CREATE TABLE app.items (id BIGINT PRIMARY KEY, name TEXT NOT NULL);` reports `table-layout` at `PRIMARY KEY`.',
    },
    [STATEMENT_LAYOUT_RULES.foreignKeyActions]: {
        description:
            'Each `REFERENCES` in a `CREATE TABLE` or an `ALTER TABLE` states both `ON UPDATE` and `ON DELETE`.',
        why: 'Postgres takes `NO ACTION` for an action that a foreign key leaves out. Both written actions show what happens to the rows that point to an updated or a deleted row.',
        fix: 'Add `ON UPDATE` and `ON DELETE`, each with the action that the key needs, such as `CASCADE`, `RESTRICT`, `SET NULL`, or `NO ACTION`.',
        example:
            '`owner_id BIGINT REFERENCES app.owners (id) ON DELETE CASCADE` reports `foreign-key-actions`, as it leaves out `ON UPDATE`.',
    },
} as const satisfies RuleExplanations;
// The order of the table constraints of a CREATE TABLE, by their type in the parse tree. A constraint of these types
// belongs below the columns, also when a column definition holds it.
export const TABLE_CONSTRAINT_ORDER: readonly string[] = [
    'CONSTR_PRIMARY',
    'CONSTR_UNIQUE',
    'CONSTR_EXCLUSION',
    'CONSTR_FOREIGN',
    'CONSTR_CHECK',
];
export const TABLE_LAYOUT_MESSAGES = {
    columnConstraint: 'Move this constraint out of the column definition, into a table constraint below the columns.',
    constraintOrder: 'Order the table constraints as PRIMARY KEY, UNIQUE, EXCLUDE, FOREIGN KEY, then CHECK.',
    earlyConstraint: 'Move this table constraint below the columns.',
    references: 'Start REFERENCES on its own line, at the indent of the line where its constraint starts.',
    timestamps: 'Put created_at and updated_at last among the columns, in that order.',
} as const;
// The columns that end each table, in their order.
export const TIMESTAMP_COLUMNS: readonly string[] = ['created_at', 'updated_at'];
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
