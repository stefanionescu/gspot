// definer search path
export const DEFINER_FUNCTION_SQL =
    'CREATE FUNCTION grant_access() RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1 $$;\n';
export const DEFINER_REPAIRS = [
    {
        name: 'replacement',
        sql: "CREATE OR REPLACE FUNCTION public.grant_access() RETURNS void LANGUAGE sql SECURITY DEFINER SET search_path = '' AS $$ SELECT 1 $$;\n",
    },
    { name: 'removal', sql: 'DROP FUNCTION public.grant_access();\n' },
] as const;
export const SECURITY_ALTERATIONS = [
    { change: 'SECURITY DEFINER', initial: '', unsafe: true },
    { change: 'SECURITY INVOKER', initial: 'SECURITY DEFINER', unsafe: false },
    { change: 'RESET search_path', initial: "SECURITY DEFINER SET search_path = ''", unsafe: true },
    { change: 'RESET ALL', initial: "SECURITY DEFINER SET search_path = ''", unsafe: true },
] as const;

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
export const DYNAMIC_SQL_FUNCTION = (statement: string): string =>
    `CREATE FUNCTION app.purge(p_table text) RETURNS SETOF integer LANGUAGE plpgsql AS $$\nBEGIN\n    ${statement}\nEND $$;\n`;

// function declarations
export const DECLARATION_PASSES = [
    {
        name: 'a function repaired by ALTER FUNCTION in a later migration',
        migrations: [
            'CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql AS $$ SELECT p::text $$;\n',
            "ALTER FUNCTION app.label(int) SET search_path = '';\nALTER FUNCTION app.label(int) IMMUTABLE;\n",
        ],
    },
    {
        name: 'a trigger function without a volatility',
        migrations: [
            "CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$ BEGIN RETURN NEW; END $$;\n",
        ],
    },
    {
        name: 'a scalar SQL function that the planner inlines',
        migrations: ['CREATE FUNCTION app.label(p int) RETURNS text LANGUAGE sql IMMUTABLE AS $$ SELECT p::text $$;\n'],
    },
    {
        name: 'a set-returning SQL function that the planner inlines',
        migrations: [
            'CREATE FUNCTION app.list_ids(p int) RETURNS TABLE (id bigint) LANGUAGE sql STABLE AS $$ SELECT x.id FROM app.items AS x WHERE x.n = p $$;\n',
        ],
    },
    {
        name: 'a procedure that commits, which takes no SET clause and no volatility',
        migrations: [
            'CREATE PROCEDURE app.archive() LANGUAGE plpgsql AS $$ BEGIN DELETE FROM app.items; COMMIT; END $$;\n',
        ],
    },
    {
        name: 'a SECURITY DEFINER function, whose search_path postgres/definer-search-path checks',
        migrations: [
            'CREATE FUNCTION app.grant_it() RETURNS void LANGUAGE sql SECURITY DEFINER VOLATILE AS $$ SELECT 1 $$;\n',
        ],
    },
] as const;
export const DECLARATION_REPORTS = [
    {
        name: 'a function without search_path and without volatility',
        sql: 'CREATE FUNCTION app.count_items() RETURNS bigint LANGUAGE sql AS $$ SELECT count(*) FROM app.items $$;\n',
        rules: ['search-path', 'volatility'],
    },
    {
        name: 'a STRICT set-returning SQL function, which the planner does not inline',
        sql: 'CREATE FUNCTION app.list_ids(p int) RETURNS SETOF bigint LANGUAGE sql STABLE STRICT AS $$ SELECT x.id FROM app.items AS x WHERE x.n = p $$;\n',
        rules: ['search-path'],
    },
    {
        name: 'a scalar SQL function with a subquery, which the planner does not inline',
        sql: 'CREATE FUNCTION app.next_n(p int) RETURNS int LANGUAGE sql STABLE AS $$ SELECT (SELECT max(x.n) FROM app.items AS x) + p $$;\n',
        rules: ['search-path'],
    },
    {
        name: 'a VOLATILE set-returning SQL function, which the planner does not inline',
        sql: 'CREATE FUNCTION app.list_ids() RETURNS TABLE (id bigint) LANGUAGE sql VOLATILE AS $$ SELECT x.id FROM app.items AS x $$;\n',
        rules: ['search-path'],
    },
    {
        name: 'a procedure without search_path that does not commit, which needs no volatility',
        sql: 'CREATE PROCEDURE app.archive() LANGUAGE plpgsql AS $$ BEGIN DELETE FROM app.items; END $$;\n',
        rules: ['search-path'],
    },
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
] as const;

// function size
export const FUNCTION_SIZE_LIMITS =
    '[limits.sql]\nmax_function_lines = 7\nmax_function_statements = 4\nmax_block_nesting = 1\nmax_function_parameters = 2\n';
export const FUNCTION_SIZE_FINDINGS = [
    { line: 1, rule: 'function-lines', message: 'app.settle has 8 code lines, over the limit of 7.' },
    { line: 1, rule: 'function-statements', message: 'app.settle has 5 statements, over the limit of 4.' },
    { line: 1, rule: 'block-nesting', message: 'app.settle has 2 levels of nesting, over the limit of 1.' },
    { line: 1, rule: 'function-parameters', message: 'app.settle has 3 parameters, over the limit of 2.' },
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
    v_total := v_total + p_three;
    RETURN v_total;
END $$;
`;
export const SMALL_SETTLE_SQL =
    'CREATE OR REPLACE FUNCTION app.settle(p_one int, p_two int, p_three int) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n';
export const TWO_STATEMENT_SQL =
    'CREATE FUNCTION app.pair() RETURNS int LANGUAGE sql AS $$\nSELECT 1;\nSELECT 2;\n$$;\n';

// trivial functions
export const DOUBLE_FUNCTION_SQL =
    'CREATE FUNCTION app.double(p int) RETURNS int LANGUAGE sql AS $$ SELECT p * 2 $$;\n';
export const FIVE_LINE_FUNCTION_SQL = `CREATE FUNCTION app.clamp(p int) RETURNS int LANGUAGE plpgsql AS $$
BEGIN
    IF p < 0 THEN
        RETURN 0;
    END IF;
    p := p + 1;
    RETURN p;
END $$;
`;
export const TOTAL_FUNCTION_SQL =
    'CREATE FUNCTION app.total(p int) RETURNS int LANGUAGE sql AS $$ SELECT app.double(p) + 1 $$;\nGRANT EXECUTE ON FUNCTION app.total(int) TO reader;\n';
export const TRIGGER_FUNCTION_SQL =
    'CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;\n';
export const TWICE_FUNCTION_SQL =
    'CREATE FUNCTION app.twice(p int) RETURNS int LANGUAGE sql AS $$ SELECT app.double(p) * 2 $$;\nGRANT EXECUTE ON FUNCTION app.twice(int) TO reader;\n';
