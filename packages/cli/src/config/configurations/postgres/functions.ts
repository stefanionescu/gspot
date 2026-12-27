import type { SIZE_LIMITS } from '#cli/config/configurations/shared.ts';
import type { RuleExplanation, RuleExplanations } from '#cli/types/tools.ts';
import { PUBLIC_SCHEMA } from '#cli/config/configurations/postgres/schema.ts';
import { STALE_IGNORE_RULE, STALE_IGNORE_EXPLANATION } from '#cli/config/engine.ts';

// definer-search-path check
export const COPIED_PATH_MESSAGE =
    "This SECURITY DEFINER function takes its search_path FROM CURRENT, so the session that runs the migration chooses it. Set search_path = '' and qualify every name inside it.";
export const DEFINER_REASON_MESSAGE =
    'This SECURITY DEFINER function has no comment directly above its CREATE. Write one that says why it runs with the rights of its owner.';
export const DEFINER_REASON_RULE = 'definer-reason';
export const DEFINER_SEARCH_PATH_RULE = 'search-path';
export const DEFINER_FUNCTION_EXPLANATIONS = {
    [DEFINER_SEARCH_PATH_RULE]: {
        description:
            'Each SECURITY DEFINER function sets a search_path that the migration states and that names neither `public` nor `"$user"`, such as `SET search_path = \'\'`.',
        why: 'A definer function runs with the rights of its owner, and a caller who controls the search path chooses the objects it touches.',
        fix: "Set `search_path = ''` in the definition and qualify every name inside it, or run `ALTER FUNCTION ... SET search_path = ''` in a new migration.",
        example:
            '`CREATE FUNCTION app.list_members() ... SECURITY DEFINER` without `SET search_path`, or with `SET search_path = public`, reports `search-path`.',
    },
    [DEFINER_REASON_RULE]: {
        description:
            'A SECURITY DEFINER function whose last `CREATE` comes after `postgres.frozen_through` has a comment directly above that `CREATE`, on a line that holds only comments.',
        why: 'A definer function runs with the rights of its owner instead of its caller, so the migration says why.',
        fix: 'Directly above the `CREATE`, write a `--` comment that says why the function runs as its owner. For a function of a committed migration, write `CREATE OR REPLACE FUNCTION` under such a comment in a new migration.',
        example:
            '`CREATE FUNCTION app.list_members() ... SECURITY DEFINER` with no comment on the line above it reports `definer-reason`.',
    },
    [STALE_IGNORE_RULE]: STALE_IGNORE_EXPLANATION,
} as const satisfies RuleExplanations;
export const SECURITY_DEFINER_MESSAGE =
    'This SECURITY DEFINER function sets no search_path. Set an explicit search_path so callers cannot choose the objects it accesses.';

// dynamic-sql check
export const CONCATENATION_OPERATOR = '||';
export const DYNAMIC_SQL_MESSAGE =
    'This EXECUTE builds SQL from joined text. Use format() with %I for names and %L for values, or pass values with EXECUTE ... USING.';
export const DYNAMIC_SQL_RULE = 'dynamic-sql';
export const DYNAMIC_SQL_EXPLANATIONS = {
    [DYNAMIC_SQL_RULE]: {
        description:
            'An EXECUTE in a function builds its SQL with `format()` and `%I` or `%L`, or passes values with `USING`.',
        why: 'Text joined into SQL lets a value that holds a quote change the statement, which is SQL injection.',
        fix: 'Write `format()` with `%I` for names and `%L` for values, or pass the values with `EXECUTE ... USING`.',
        example:
            "`EXECUTE 'SELECT * FROM ' || p_table;` reports `dynamic-sql`. Write `EXECUTE format('SELECT * FROM %I', p_table);`.",
    },
    [STALE_IGNORE_RULE]: STALE_IGNORE_EXPLANATION,
} as const satisfies RuleExplanations;
export const FORMAT_FUNCTION = 'format';
// A string constant holds its text at `A_Const.sval.sval`.
export const STRING_CONSTANT_PATH = ['A_Const', 'sval', 'sval'] as const;
export const UNQUOTED_FORMAT = '%s';

// function keys
// The key of a function in the schema replay, which its findings give as their fingerprint: its schema and name, then its
// argument types in parentheses.
export const FUNCTION_FINGERPRINT = /^[^().]+\.[^()]+\([^()]*\)$/u;

// function-declarations check
export const FUNCTION_DECLARATION_RULES = { searchPath: 'search-path', volatility: 'volatility' } as const;
export const FUNCTION_DECLARATION_EXPLANATIONS = {
    [FUNCTION_DECLARATION_RULES.searchPath]: {
        description:
            "Each function sets a search_path that names no schema but `pg_catalog` and `pg_temp`, such as `SET search_path = ''`. A procedure that commits or rolls back needs none, because Postgres refuses transaction control in a procedure with a `SET` clause. A SQL function that the planner inlines needs none, because a `SET` clause of any setting stops the inlining. A function with a SQL-standard body, `BEGIN ATOMIC ... END` or `RETURN`, needs none, because Postgres resolves its names when it creates the function.",
        why: 'A function that resolves names through the search path of its caller runs the objects that the caller puts first. A search_path that names a schema lets each role that can create objects there choose what the function runs.',
        fix: "Add `SET search_path = ''` to the definition and qualify every name in the body, or run `ALTER FUNCTION ... SET search_path = ''` in a new migration. In a SQL function that the planner inlines, qualify every name instead.",
        example:
            '`CREATE FUNCTION app.count_items() ... AS $$ SELECT count(*) FROM app.items $$;` without `SET search_path`, or with `SET search_path = app`, reports `search-path`.',
    },
    [FUNCTION_DECLARATION_RULES.volatility]: {
        description:
            'Each function that is not a trigger function or a procedure declares `IMMUTABLE`, `STABLE`, or `VOLATILE`.',
        why: 'Postgres treats an undeclared function as `VOLATILE`, so it calls it again for every row and cannot use it in an index.',
        fix: 'Mark the function `IMMUTABLE` or `STABLE` when it only reads, and `VOLATILE` when it writes, or run `ALTER FUNCTION ... STABLE` in a new migration.',
        example: '`CREATE FUNCTION app.count_items() RETURNS bigint LANGUAGE sql AS $$ ... $$;` reports `volatility`.',
    },
    [STALE_IGNORE_RULE]: STALE_IGNORE_EXPLANATION,
} as const satisfies RuleExplanations;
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
// The AS clause of a function in these languages names compiled code, such as an object file and a symbol, not a body.
export const COMPILED_LANGUAGES: ReadonlySet<string> = new Set(['c', 'internal']);
export const FUNCTION_SHAPE_RULES = {
    immediateReturn: 'immediate-return',
    copiedParameter: 'copied-parameter',
    literalVariable: 'literal-variable',
    unusedVariable: 'unused-variable',
    unusedParameter: 'unused-parameter',
    lostError: 'lost-error',
    quotedBody: 'quoted-body',
} as const;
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
    [FUNCTION_SHAPE_RULES.quotedBody]: {
        description:
            'A function after the frozen migrations uses dollar quotes, such as `$$`, or a SQL-standard body with `RETURN` or `BEGIN ATOMIC`. A function in `LANGUAGE c` or `LANGUAGE internal` names compiled code instead, and is exempt.',
        why: 'gspot and SQLFluff skip a function body in single quotes.',
        fix: "Write the body between `$$` quotes, and turn each doubled quote `''` inside it back into one quote.",
        example:
            "`CREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS 'SELECT 1';` reports `quoted-body`. Write `AS $$ SELECT 1 $$`.",
    },
    [STALE_IGNORE_RULE]: STALE_IGNORE_EXPLANATION,
} as const satisfies RuleExplanations;
export const LITERAL_PATTERNS = [/^[+-]?\d+(?:\.\d+)?$/u, /^E?'(?:[^']|'')*'$/iu, /^(?:true|false|null)$/iu] as const;
export const LOST_ERROR_MESSAGE =
    'This WHEN OTHERS handler drops the error. Re-raise it, or put SQLERRM and SQLSTATE in what it logs or returns.';
export const OTHERS_CONDITION = 'others';
export const QUOTED_BODY_MESSAGE = 'Write the body between `$$` quotes, so that gspot and SQLFluff read it.';
// PL/pgSQL gives RAISE EXCEPTION the error level 21, the one that ends the call.
export const RAISE_EXCEPTION_LEVEL = 21;
export const STRING_LITERAL_START = /^E?'/iu;

// function-size check
// A PL/pgSQL line that only opens, labels, or closes a block, read with its strings and comments blank, so that a quoted
// label leaves only its angle brackets. END IF, END LOOP, and END CASE close a statement and stay code.
export const BLOCK_FRAME_LINE =
    /^(?!end\s+(?:if|loop|case)\b)(?:declare|begin|exception|<<[\s\w$]*>>|end\b[\s\w$]*;?)$/iu;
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
export const POSTGRES_FUNCTION_SIZE_EXPLANATIONS = {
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
    [STALE_IGNORE_RULE]: STALE_IGNORE_EXPLANATION,
} as const satisfies Readonly<
    Record<
        | Extract<
              (typeof SIZE_LIMITS)[number],
              {
                  limit:
                      | 'max_function_lines'
                      | 'max_function_statements'
                      | 'max_block_nesting'
                      | 'max_function_parameters';
              }
          >['rule']
        | typeof STALE_IGNORE_RULE,
        RuleExplanation
    >
>;

// search path
export const COPIED_SEARCH_PATH = 'search_path FROM CURRENT';
// Any role that can create objects in these schemas chooses what a name in the function resolves to.
export const EXPOSED_SCHEMAS: ReadonlySet<string> = new Set([PUBLIC_SCHEMA, '$user']);
// A search_path of these schemas resolves no name outside the built-in catalog and the session's temporary objects.
export const SAFE_SCHEMAS: ReadonlySet<string> = new Set(['', 'pg_catalog', 'pg_temp']);

// trivial-functions check
export const TRIVIAL_FUNCTION_RULE = 'trivial-function';
export const POSTGRES_TRIVIAL_EXPLANATIONS = {
    [TRIVIAL_FUNCTION_RULE]: {
        description:
            'Flags SQL and PL/pgSQL routines after the frozen migrations with at most `limits.sql.trivial_function_statements` statements. Trigger and event trigger functions are exempt.',
        why: 'A small wrapper can hide a simple expression. A short routine can also be a public API that other applications call.',
        fix: 'Review callers, grants, and external uses. Inline the code only if the callers can safely replace the function.',
        example:
            'A `LANGUAGE sql` function `app.double(p int)` whose body is `SELECT p * 2` reports `trivial-function`. Check where clients use `app.double` before moving the expression.',
    },
    [STALE_IGNORE_RULE]: STALE_IGNORE_EXPLANATION,
} as const satisfies RuleExplanations;
