// dynamic sql
export const DYNAMIC_SQL_CASES = [
    { name: 'text joined with ||', reported: true, statement: "EXECUTE 'DELETE FROM ' || p_table;" },
    {
        name: 'a value put into format() with %s',
        reported: true,
        statement: "EXECUTE format('DELETE FROM %s', p_table);",
    },
    {
        name: 'a query of RETURN QUERY EXECUTE joined with ||',
        reported: true,
        statement: "RETURN QUERY EXECUTE 'SELECT 1 FROM ' || p_table;",
    },
    {
        name: 'a name quoted by format() with %I',
        reported: false,
        statement: "EXECUTE format('DELETE FROM %I', p_table);",
    },
    {
        name: 'a value passed with USING',
        reported: false,
        statement: "EXECUTE 'DELETE FROM app.items WHERE owner = $1' USING p_table;",
    },
    { name: 'a constant statement', reported: false, statement: "EXECUTE 'TRUNCATE app.items';" },
] as const;

// function shape
export const SHAPE_CASES = [
    {
        rule: 'immediate-return',
        line: 5,
        sql: `CREATE FUNCTION app.is_valid(p_text text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
    v_valid boolean;
BEGIN
    v_valid := p_text ~* '^[a-z]+$';
    RETURN v_valid;
END $$;
`,
        fixed: `CREATE FUNCTION app.is_valid(p_text text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    RETURN p_text ~* '^[a-z]+$';
END $$;
`,
    },
    {
        rule: 'copied-parameter',
        line: 3,
        sql: `CREATE FUNCTION app.has_text(p_value text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
    v_text text := p_value;
BEGIN
    RETURN v_text IS NOT NULL;
END $$;
`,
        fixed: `CREATE FUNCTION app.has_text(p_value text) RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
    RETURN p_value IS NOT NULL;
END $$;
`,
    },
    {
        rule: 'literal-variable',
        line: 3,
        sql: `CREATE FUNCTION app.title(p_user uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
    v_title text;
BEGIN
    v_title := '*Call Started*';
    RETURN format('%s %s', v_title, p_user);
END $$;
`,
        fixed: `CREATE FUNCTION app.title(p_user uuid) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
    v_title CONSTANT text := '*Call Started*';
BEGIN
    RETURN format('%s %s', v_title, p_user);
END $$;
`,
    },
    {
        rule: 'unused-variable',
        line: 3,
        sql: `CREATE FUNCTION app.count_orders(p_user uuid) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
    v_count integer;
BEGIN
    SELECT count(*) INTO v_count FROM app.orders WHERE user_id = p_user;
    RETURN 1;
END $$;
`,
        fixed: `CREATE FUNCTION app.count_orders(p_user uuid) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
    v_count integer;
BEGIN
    SELECT count(*) INTO v_count FROM app.orders WHERE user_id = p_user;
    RETURN v_count;
END $$;
`,
    },
    {
        rule: 'unused-parameter',
        line: 1,
        sql: `CREATE FUNCTION app.greet(p_name text, p_note text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN 'Hello ' || p_name;
END $$;
`,
        fixed: `CREATE FUNCTION app.greet(p_name text, _p_note text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
    RETURN 'Hello ' || p_name;
END $$;
`,
    },
    {
        rule: 'lost-error',
        line: 6,
        sql: `CREATE FUNCTION app.notify(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM app.send(p_user);
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Failed to send';
END $$;
`,
        fixed: `CREATE FUNCTION app.notify(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM app.send(p_user);
EXCEPTION
    WHEN OTHERS THEN
        RAISE WARNING 'Failed to send: % (%)', SQLERRM, SQLSTATE;
END $$;
`,
    },
    {
        rule: 'quoted-body',
        line: 1,
        sql: "CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql IMMUTABLE AS 'SELECT p::text';\n",
        fixed: 'CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT p::text $$;\n',
    },
] as const;
export const SHAPE_PASSES = [
    {
        name: 'a handler that re-raises the error',
        sql: `CREATE FUNCTION app.retry(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    PERFORM app.send(p_user);
EXCEPTION
    WHEN OTHERS THEN
        RAISE;
END $$;
`,
    },
    {
        name: 'a handler that reads the stacked diagnostics, and a variable read in a RAISE parameter',
        sql: `CREATE FUNCTION app.report(p_user uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    v_message text;
BEGIN
    PERFORM app.send(p_user);
EXCEPTION
    WHEN OTHERS THEN
        GET STACKED DIAGNOSTICS v_message = MESSAGE_TEXT;
        RAISE WARNING 'Failed: %', v_message;
END $$;
`,
    },
    {
        name: 'a C function, whose AS clause names its object file and symbol',
        sql: "CREATE FUNCTION app.add_one(int) RETURNS int LANGUAGE c STRICT AS '$libdir/app', 'add_one';\n",
    },
    {
        name: 'a function with a SQL-standard body, which has no AS clause',
        sql: 'CREATE FUNCTION app.one() RETURNS int LANGUAGE sql IMMUTABLE RETURN 1;\n',
    },
] as const;

// function size
export const FRAMED_BLOCKS_MESSAGE =
    'app.total has 11 code lines, over the limit of 10 in limits.sql.max_function_lines.';
export const FRAMED_BLOCKS_SQL = `CREATE FUNCTION app.total(p_count int) RETURNS int LANGUAGE plpgsql AS $$
<<outer>>
DECLARE
    v_total int := 0;
BEGIN
    FOR i IN 1..p_count LOOP
        DECLARE
            v_step int := i * 2;
        BEGIN
            IF v_step > 10 THEN
                EXIT;
            END IF;
            v_total := v_total + v_step;
        EXCEPTION
            WHEN numeric_value_out_of_range THEN
                v_total := 0;
        END;
    END LOOP;
    RETURN v_total;
END outer;
$$;
`;
export const FUNCTION_SIZE_LIMITS = `[limits.sql]
max_function_lines = 7
max_function_statements = 4
max_block_nesting = 1
max_function_parameters = 2
`;
export const FUNCTION_SIZE_FINDINGS = [
    {
        line: 1,
        rule: 'function-lines',
        message: 'app.settle has 8 code lines, over the limit of 7 in limits.sql.max_function_lines.',
    },
    {
        line: 1,
        rule: 'function-statements',
        message: 'app.settle has 5 statements, over the limit of 4 in limits.sql.max_function_statements.',
    },
    {
        line: 1,
        rule: 'block-nesting',
        message: 'app.settle has 2 levels of nesting, over the limit of 1 in limits.sql.max_block_nesting.',
    },
    {
        line: 1,
        rule: 'function-parameters',
        message: 'app.settle has 3 parameters, over the limit of 2 in limits.sql.max_function_parameters.',
    },
] as const;
export const FUNCTION_SIZE_SQL = `CREATE FUNCTION app.settle(p_one int, p_two int, p_three int) RETURNS int LANGUAGE plpgsql AS $$
DECLARE
    v_total int := 0;
BEGIN
    IF p_one > 0 THEN
        FOR i IN 1..p_two LOOP
            v_total := v_total + i;
        END LOOP;
    END IF;

    -- Add the third value last.
    v_total := v_total + p_three;
    RETURN v_total;
END $$;
`;
export const SMALL_SETTLE_SQL =
    'CREATE OR REPLACE FUNCTION app.settle(p_one int, p_two int, p_three int) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n';
export const TWO_STATEMENT_SQL = `CREATE FUNCTION app.pair() RETURNS int LANGUAGE sql AS $$
SELECT 1;
SELECT 2;
$$;
`;

// trivial functions
export const BUMP_FUNCTION_SQL = `CREATE FUNCTION app.bump(p int) RETURNS int LANGUAGE plpgsql AS $$
BEGIN
    RETURN p + 1;
END $$;
`;
export const CLAMP_FINDING_MESSAGE =
    'app.clamp has 3 statements. Functions with 3 or fewer statements are reported. Inline it into its callers and delete it.';
export const CLAMP_FUNCTION_SQL = `CREATE FUNCTION app.clamp(p int) RETURNS int LANGUAGE plpgsql AS $$
BEGIN
    p := greatest(p, 0);
    p := p + 1;
    RETURN p;
END $$;
`;
export const COUNTED_FUNCTION_MESSAGES = [
    'app.bump has 1 statement. Functions with 2 or fewer statements are reported. Inline it into its callers and delete it.',
    'app.pair has 2 statements. Functions with 2 or fewer statements are reported. Inline it into its callers and delete it.',
] as const;
export const DOUBLE_FUNCTION_SQL =
    'CREATE FUNCTION app.double(p int) RETURNS int LANGUAGE sql AS $$ SELECT p * 2 $$;\n';
export const SHORT_FUNCTION_FINDINGS = [
    {
        line: 1,
        message:
            'app.double has 1 statement. Functions with 2 or fewer statements are reported. Inline it into its callers and delete it.',
    },
    {
        line: 2,
        message:
            'app.total has 1 statement. Functions with 2 or fewer statements are reported. Inline it into its callers and delete it.',
    },
    {
        line: 1,
        message:
            'app.twice has 1 statement. Functions with 2 or fewer statements are reported. Inline it into its callers and delete it.',
    },
] as const;
export const TOTAL_FUNCTION_SQL =
    'CREATE FUNCTION app.total(p int) RETURNS int LANGUAGE sql AS $$ SELECT app.double(p) + 1 $$;\nGRANT EXECUTE ON FUNCTION app.total(int) TO reader;\n';
export const TRIGGER_FUNCTION_SQL =
    'CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;\n';
export const TWICE_FUNCTION_SQL =
    'CREATE FUNCTION app.twice(p int) RETURNS int LANGUAGE sql AS $$ SELECT app.double(p) * 2 $$;\nGRANT EXECUTE ON FUNCTION app.twice(int) TO reader;\n';
export const UNCOUNTED_FUNCTIONS_SQL = `CREATE FUNCTION app.add(a int, b int) RETURNS int LANGUAGE plv8 AS $$ return a + b; $$;
CREATE FUNCTION app.subtract(a int, b int) RETURNS int AS 'arithmetic', 'subtract' LANGUAGE c;
CREATE FUNCTION app.broken(p int) RETURNS int LANGUAGE sql AS $$ SELECT p FROM $$;
`;
