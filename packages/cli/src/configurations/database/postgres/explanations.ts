import { SYNTAX_EXPLANATIONS } from '#cli/configurations/syntax.ts';
import type { RuleExplanation, RuleExplanations } from '#cli/types/tools.ts';

import {
    FROZEN_RULE,
    POLICY_RULES,
    SECTION_RULES,
    GRANT_ALL_RULE,
    MIGRATION_RULES,
    POLICY_NAME_RULE,
    DRIFT_GUARD_RULE,
    DYNAMIC_SQL_RULE,
    PUBLIC_CALL_RULE,
    ROW_SECURITY_RULE,
    TRIGGER_GRANT_RULE,
    FUNCTION_SHAPE_RULES,
    TRIVIAL_FUNCTION_RULE,
    type FUNCTION_SIZE_LIMITS,
    FUNCTION_DECLARATION_RULES,
} from '#cli/config/configurations/postgres.ts';

export const DYNAMIC_SQL_EXPLANATIONS = {
    [DYNAMIC_SQL_RULE]: {
        description:
            'An EXECUTE in a function builds its SQL with `format()` and `%I` or `%L`, or passes values with `USING`.',
        why: 'Text joined into SQL lets a value that holds a quote change the statement, which is SQL injection.',
        fix: 'Write `format()` with `%I` for names and `%L` for values, or pass the values with `EXECUTE ... USING`.',
        example:
            "`EXECUTE 'SELECT * FROM ' || p_table;` reports `dynamic-sql`. Write `EXECUTE format('SELECT * FROM %I', p_table);`.",
    },
} as const satisfies RuleExplanations;

export const EDITED_MIGRATION_EXPLANATIONS = {
    [FROZEN_RULE]: {
        description: 'A committed migration keeps its committed text.',
        why: 'A database that already ran the migration skips the new text, so it drifts from a new database.',
        fix: 'Undo the edit, and put the change in a new migration.',
        example: 'A changed column type in a committed `20260101_create_orders.sql` reports `frozen`.',
    },
    [DRIFT_GUARD_RULE]: {
        description:
            'No migration after `postgres.frozen_through` uses `IF NOT EXISTS`, except `CREATE INDEX CONCURRENTLY`.',
        why: 'The guard skips the statement when the object exists in another shape, so the schema drifts unnoticed.',
        fix: 'Remove `IF NOT EXISTS`, so that the migration fails when the object already exists.',
        example: '`CREATE TABLE IF NOT EXISTS orders (id bigint)` reports `drift-guard`.',
    },
} as const satisfies RuleExplanations;

export const FUNCTION_DECLARATION_EXPLANATIONS = {
    [FUNCTION_DECLARATION_RULES.searchPath]: {
        description: "Each function sets its search_path, such as `SET search_path = ''`.",
        why: 'A function that resolves names through the search path of its caller runs the objects that the caller puts first.',
        fix: "Add `SET search_path = ''` to the definition and qualify every name in the body, or run `ALTER FUNCTION ... SET search_path = ''` in a new migration.",
        example:
            '`CREATE FUNCTION app.label(p int) ... AS $$ ... $$;` without `SET search_path` reports `search-path`.',
    },
    [FUNCTION_DECLARATION_RULES.volatility]: {
        description: 'Each function that is not a trigger function declares `IMMUTABLE`, `STABLE`, or `VOLATILE`.',
        why: 'Postgres treats an undeclared function as `VOLATILE`, so it calls it again for every row and cannot use it in an index.',
        fix: 'Mark the function `IMMUTABLE` or `STABLE` when it only reads, and `VOLATILE` when it writes, or run `ALTER FUNCTION ... STABLE` in a new migration.',
        example: '`CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql AS $$ ... $$;` reports `volatility`.',
    },
} as const satisfies RuleExplanations;

export const FUNCTION_SHAPE_EXPLANATIONS = {
    [FUNCTION_SHAPE_RULES.immediateReturn]: {
        description: 'A PL/pgSQL function returns an expression instead of assigning it to a variable first.',
        why: 'A variable that only carries a value to the next line adds a name without adding meaning.',
        fix: 'Write `RETURN <expression>;` and delete the variable.',
        example: '`v_valid := p_text ~* pattern; RETURN v_valid;` reports `immediate-return`.',
    },
    [FUNCTION_SHAPE_RULES.copiedParameter]: {
        description: 'No variable copies a parameter that it never changes.',
        why: 'Two names for one value make a reader check whether they ever differ.',
        fix: 'Use the parameter, and delete the variable.',
        example: '`v_text TEXT := p_value;` with no later assignment to `v_text` reports `copied-parameter`.',
    },
    [FUNCTION_SHAPE_RULES.literalVariable]: {
        description: 'A variable that holds one literal for one reader is a `CONSTANT` or the literal itself.',
        why: 'A plain variable may change, so a reader searches the body for other assignments.',
        fix: 'Write the literal where the variable is read, or declare the variable `CONSTANT`.',
        example: "`v_title := '*Call Started*';` read once reports `literal-variable`.",
    },
    [FUNCTION_SHAPE_RULES.unusedVariable]: {
        description: 'A PL/pgSQL function reads each variable that it declares.',
        why: 'A variable that nothing reads is dead code, or the trace of a step that went missing.',
        fix: 'Use the variable where the function needs it, or delete it.',
        example: '`v_count int;` that only an `INTO` writes reports `unused-variable`.',
    },
    [FUNCTION_SHAPE_RULES.unusedParameter]: {
        description:
            'A PL/pgSQL function reads each parameter, unless its name starts with `_` because callers must still pass it.',
        why: 'A parameter that nothing reads makes callers pass a value that changes nothing.',
        fix: 'Use the parameter, delete it in a new migration, or rename it with a leading `_`.',
        example: '`app.settle(p_order uuid, p_note text)` that never reads `p_note` reports `unused-parameter`.',
    },
    [FUNCTION_SHAPE_RULES.lostError]: {
        description: 'A `WHEN OTHERS` handler re-raises the error, or reads `SQLERRM` or `SQLSTATE`.',
        why: 'A handler that catches every error and keeps none of it leaves no trace of why the work failed.',
        fix: 'Re-raise with `RAISE;`, or put `SQLERRM` and `SQLSTATE` in the warning or the result.',
        example: "`WHEN OTHERS THEN RAISE WARNING 'Failed to send';` reports `lost-error`.",
    },
} as const satisfies RuleExplanations;

export const FUNCTION_SIZE_EXPLANATIONS = {
    'function-lines': {
        description: 'A function has at most `limits.sql.max_function_lines` code lines.',
        why: 'A long function does several jobs, and none of them can be read or tested alone.',
        fix: 'Move each job into a helper function, or the query that builds the result into a view.',
        example: 'A function of 140 code lines with a limit of 100 reports `function-lines`.',
    },
    'function-statements': {
        description: 'A function has at most `limits.sql.max_function_statements` statements.',
        why: 'Each statement is a step that a reader must follow and a test must reach.',
        fix: 'Group the steps that belong together into a helper function.',
        example: 'A PL/pgSQL function of 41 statements with a limit of 30 reports `function-statements`.',
    },
    'block-nesting': {
        description: 'Blocks nest at most `limits.sql.max_block_nesting` levels deep in a function.',
        why: 'Each level adds a condition that a reader must hold in mind for every line inside it.',
        fix: 'Return early, or move the inner block into a helper function.',
        example: 'An `IF` inside a `LOOP` inside an `IF` inside a `FOR` with a limit of 3 reports `block-nesting`.',
    },
    'function-parameters': {
        description: 'A function takes at most `limits.sql.max_function_parameters` parameters.',
        why: 'Callers pass long argument lists in the wrong order, and Postgres matches them by type, not by name.',
        fix: 'Pass a composite type or a `jsonb` document, or split the function.',
        example: 'A function of 9 parameters with a limit of 7 reports `function-parameters`.',
    },
} as const satisfies Readonly<Record<(typeof FUNCTION_SIZE_LIMITS)[number]['rule'], RuleExplanation>>;

export const GRANT_EXPLANATIONS = {
    [GRANT_ALL_RULE]: {
        description: 'A migration names the privileges it grants instead of `ALL`.',
        why: 'A full grant includes truncating the table, adding triggers, and each privilege a later Postgres adds.',
        fix: 'Name the privileges that the role needs, such as `SELECT` alone.',
        example: '`GRANT ALL ON TABLE public.items TO app_reader;` reports `grant-all`.',
    },
    [PUBLIC_CALL_RULE]: {
        description: 'PUBLIC cannot run a `SECURITY DEFINER` function, and at level all, no function.',
        why: 'Postgres lets every role run a new function, and a definer function runs with the rights of its owner.',
        fix: 'Revoke EXECUTE from PUBLIC on the function, then grant it to the roles that call it.',
        example:
            '`CREATE FUNCTION app.promote(p uuid) ... SECURITY DEFINER ...` without `REVOKE EXECUTE ... FROM PUBLIC` reports `public-execute`.',
    },
    [TRIGGER_GRANT_RULE]: {
        description: 'No role holds an EXECUTE grant on a trigger function.',
        why: 'A trigger runs its function without the grant, so the grant only lets clients call the function directly.',
        fix: 'Revoke the grant in a new migration.',
        example:
            '`GRANT EXECUTE ON FUNCTION app.touch() TO authenticated;` on a trigger function reports `trigger-execute-grant`.',
    },
} as const satisfies RuleExplanations;

export const MIGRATION_ORDER_EXPLANATIONS = {
    [MIGRATION_RULES.order]: {
        description: 'A new migration sorts after every committed migration.',
        why: 'A database that already ran the committed migrations skips an older version, or runs it out of order.',
        fix: 'Rename the new migration with a version after the newest committed one.',
        example: 'A new `20250101_add_index.sql` after a committed `20260101_create_orders.sql` reports `order`.',
    },
    [MIGRATION_RULES.version]: {
        description: 'Each migration file name starts with a version number.',
        why: 'The version sets the order in which the migrations run.',
        fix: 'Rename the file with a version prefix, such as a timestamp.',
        example: '`add_orders.sql` reports `version`; `20260103120000_add_orders.sql` does not.',
    },
    [MIGRATION_RULES.duplicateVersion]: {
        description: 'Each migration has its own version.',
        why: 'Two files with one version run in an order that the migration tool does not define.',
        fix: 'Give one of the files a new version.',
        example: '`20260101_create_orders.sql` and `20260101_create_users.sql` report `duplicate-version`.',
    },
    ...SYNTAX_EXPLANATIONS,
} as const satisfies RuleExplanations;

export const ROW_SECURITY_EXPLANATIONS = {
    [ROW_SECURITY_RULE]: {
        description: 'Each table in a schema of `postgres.client_schemas` turns on row level security.',
        why: 'Without it, any role that has a grant on the table reads and writes every row.',
        fix: 'Run `ALTER TABLE <table> ENABLE ROW LEVEL SECURITY;` in a migration, and add policies.',
        example: 'A `public.orders` table without `ENABLE ROW LEVEL SECURITY` reports `row-security`.',
    },
    [POLICY_RULES.view]: {
        description: 'Each view in a client schema sets `security_invoker = true`.',
        why: 'A view runs as its owner by default, so it skips the row level security of its tables.',
        fix: 'Create the view `WITH (security_invoker = true)`.',
        example:
            '`CREATE VIEW public.order_totals AS SELECT ...` without the option reports `view-without-security-invoker`.',
    },
    [POLICY_RULES.roles]: {
        description: 'After the frozen migrations, each policy names its roles with `TO`.',
        why: 'A policy without `TO` applies to every role, `anon` included.',
        fix: 'Name the roles after `TO`, such as `TO authenticated`.',
        example: '`CREATE POLICY read_own ON orders USING (...)` without `TO` reports `policy-without-roles`.',
    },
    [POLICY_RULES.identityCall]: {
        description:
            'After the frozen migrations, a policy wraps `auth.uid()` and `current_setting()` in `(select ...)`.',
        why: 'A bare call runs once for each row, which slows queries on large tables.',
        fix: 'Write `(select auth.uid())` instead of `auth.uid()`.',
        example: '`USING (user_id = auth.uid())` reports `per-row-identity-call`.',
    },
    [POLICY_RULES.open]: {
        description: 'After the frozen migrations, a `USING (true)` policy has a comment that gives the reason.',
        why: 'An open policy gives the covered roles every row, and a reader needs to know that it is on purpose.',
        fix: 'Write a `--` comment next to the policy with the reason.',
        example: '`CREATE POLICY read_all ON plans USING (true);` with no comment reports `open-policy`.',
    },
} as const satisfies RuleExplanations;

export const TRIVIAL_FUNCTION_EXPLANATIONS = {
    [TRIVIAL_FUNCTION_RULE]: {
        description:
            'A function of `limits.sql.trivial_function_lines` code lines or fewer has more than one caller, a trigger, or a grant.',
        why: 'A tiny function with one caller adds a name and a jump to read, and hides what the caller does.',
        fix: 'Move its code into the one place that calls it, and drop the function in a new migration.',
        example:
            'A one-line `app.double(p int)` that only `app.total()` calls reports `trivial-function`. Write `p * 2` in `app.total()`.',
    },
} as const satisfies RuleExplanations;

export const POLICY_NAME_EXPLANATIONS = {
    [POLICY_NAME_RULE]: {
        description:
            'A policy is named `<role>_can_<action>_<subject>`: its role, `read`, `insert`, `update`, `delete`, or `manage` for `FOR ALL`, and what it guards. `user` may stand for the `authenticated` role.',
        why: 'A name that says who may do what lets a reader find the policy of a role and an action without reading its expressions.',
        fix: 'Rename the policy in the migration that creates it, or with `ALTER POLICY ... RENAME TO` in a new migration.',
        example:
            '`CREATE POLICY reads_orders ON app.orders FOR SELECT TO shopper ...` reports `policy-name`. Name it `shopper_can_read_orders`.',
    },
} as const satisfies RuleExplanations;

const SECTION_ORDER =
    'Extensions, Schema, Roles, Types, Check functions, Tables, Internal functions, Trigger functions, RPC functions, Views, Indexes, Triggers, Row Level Security, Comments, Grants, Rows, Buckets, Cron, Realtime, Data API';

export const SECTION_EXPLANATIONS = {
    [SECTION_RULES.banner]: {
        description:
            'Each section of a migration opens with a banner: a line of `--` and 76 `=`, one title line, and the same line again. The title names a section, with `: <topic>` after it for a topic.',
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
            'A function sits above Tables, under Check functions, only when a table of the migration calls it in a check, a default, or a generated column.',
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
            'Row Level Security turns on row level security for every table first, then holds the policies, both in the order that the migration creates the tables.',
        why: 'A reader then sees at once which tables are protected, and finds the policies of a table where its creation order puts them.',
        fix: 'Move the `ENABLE ROW LEVEL SECURITY` lines above the first policy, and order both by table.',
        example: '`ENABLE ROW LEVEL SECURITY` after a `CREATE POLICY` reports `row-security-order`.',
    },
} as const satisfies RuleExplanations;
