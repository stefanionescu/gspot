import { LABEL_FUNCTION_SQL } from '#tests/config/configurations/database/postgres/declarations.ts';

// function shape
export const IMMEDIATE_RETURN_FINDING = {
    fingerprint: 'app.is_valid(text)',
    message: 'app.is_valid(text): Return the expression directly instead of assigning it to v_valid first.',
} as const;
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
        fixed: LABEL_FUNCTION_SQL,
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

// intentional unused parameters
export const PARAMETER_CONTROLS = `CREATE TABLE _bad_table (id INT);
CREATE FUNCTION app.add_value(p_value INT) RETURNS INT LANGUAGE plpgsql AS $$
BEGIN
    RETURN p_value + 1;
END
$$;
CREATE FUNCTION app.value(_p_extra INT) RETURNS INT LANGUAGE sql RETURN 1;
CREATE FUNCTION app.items(p_item INT) RETURNS TABLE (_item INT) LANGUAGE sql RETURN p_item;
`;
export const UNUSED_ARGUMENTS = [
    { name: 'p_keep', unused: true, badCase: false },
    { name: '_p_keep', unused: false, badCase: false },
    { name: '_', unused: true, badCase: true },
    { name: '__p_keep', unused: true, badCase: true },
    { name: '"_pKeep"', unused: false, badCase: true },
] as const;
