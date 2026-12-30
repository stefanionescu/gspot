export const FUNCTION_HEADER_CASES = [
    {
        name: 'a function on one line, which gains SECURITY INVOKER',
        sql: "CREATE FUNCTION app.count_items() RETURNS bigint STABLE LANGUAGE sql SET search_path = '' AS $$ SELECT count(*) FROM app.items $$;\n",
        rules: ['function-layout'],
        fixed: `CREATE FUNCTION app.count_items()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$ SELECT count(*) FROM app.items $$;
`,
    },
    {
        // The words of the body, such as BEGIN and RETURN, start no clause, and the body keeps its lines.
        name: 'a trigger function whose clauses follow its body',
        sql: `CREATE OR REPLACE FUNCTION app.touch() RETURNS trigger AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = '';
`,
        rules: ['function-layout'],
        fixed: `CREATE OR REPLACE FUNCTION app.touch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
`,
    },
    {
        name: 'an indented header whose RETURNS TABLE spans lines',
        sql: `CREATE FUNCTION app.list_items()
    RETURNS TABLE (
        id bigint,
        name text
    )
    LANGUAGE sql
    STABLE
    SECURITY INVOKER
    AS $$ SELECT id, name FROM app.items $$;
`,
        rules: ['function-layout'],
        fixed: `CREATE FUNCTION app.list_items()
RETURNS TABLE (
    id bigint,
    name text
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$ SELECT id, name FROM app.items $$;
`,
    },
    {
        // RETURNS NULL starts a form of STRICT, and each SET keeps its place among the others.
        name: 'a header with each kind of clause out of order',
        sql: "CREATE FUNCTION app.double_rows(a integer) RETURNS SETOF integer SET search_path = '' SET work_mem = '64MB' SUPPORT app.double_support COST 10 ROWS 5 PARALLEL SAFE EXTERNAL SECURITY DEFINER RETURNS NULL ON NULL INPUT NOT LEAKPROOF IMMUTABLE WINDOW TRANSFORM FOR TYPE integer LANGUAGE sql AS $$ SELECT a * 2 $$;\n",
        rules: ['function-layout'],
        fixed: `CREATE FUNCTION app.double_rows(a integer)
RETURNS SETOF integer
LANGUAGE sql
TRANSFORM FOR TYPE integer
WINDOW
IMMUTABLE
NOT LEAKPROOF
RETURNS NULL ON NULL INPUT
EXTERNAL SECURITY DEFINER
PARALLEL SAFE
COST 10
ROWS 5
SUPPORT app.double_support
SET search_path = ''
SET work_mem = '64MB'
AS $$ SELECT a * 2 $$;
`,
    },
    {
        name: 'a procedure, which has no RETURNS',
        sql: 'CREATE PROCEDURE app.archive_items() LANGUAGE sql AS $$ DELETE FROM app.items $$;\n',
        rules: ['function-layout'],
        fixed: `CREATE PROCEDURE app.archive_items()
LANGUAGE sql
SECURITY INVOKER
AS $$ DELETE FROM app.items $$;
`,
    },
    {
        // The comment and the AS of the body belong to the body, which keeps its text.
        name: 'a function whose SQL-standard body holds a comment and an AS',
        sql: `CREATE FUNCTION app.item_names() RETURNS SETOF text LANGUAGE sql STABLE BEGIN ATOMIC
    -- Each item, by its name.
    SELECT name AS label FROM app.items;
END;
`,
        rules: ['function-layout'],
        fixed: `CREATE FUNCTION app.item_names()
RETURNS SETOF text
LANGUAGE sql
STABLE
SECURITY INVOKER
BEGIN ATOMIC
    -- Each item, by its name.
    SELECT name AS label FROM app.items;
END;
`,
    },
    {
        // list-layout lays out the parameters, so their lines and their comment stay.
        name: 'a function whose parameters stand one per line around a comment',
        sql: `CREATE FUNCTION app.find_item(
    -- The item to find.
    item_id bigint,
    item_name text
) RETURNS bigint LANGUAGE sql STABLE SECURITY INVOKER AS $$ SELECT item_id $$;
`,
        rules: ['function-layout'],
        fixed: `CREATE FUNCTION app.find_item(
    -- The item to find.
    item_id bigint,
    item_name text
)
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$ SELECT item_id $$;
`,
    },
    {
        // The fix keeps the CRLF line ends of the file.
        name: 'a function with a RETURN body in a file with CRLF line ends',
        sql: "SET lock_timeout = '1s';\r\nCREATE FUNCTION app.add_one(a integer) RETURNS integer LANGUAGE sql IMMUTABLE RETURN a + 1;\r\n",
        rules: ['function-layout'],
        fixed: `SET lock_timeout = '1s';
CREATE FUNCTION app.add_one(a integer)
RETURNS integer
LANGUAGE sql
IMMUTABLE
SECURITY INVOKER
RETURN a + 1;
`.replaceAll('\n', '\r\n'),
    },
    {
        name: 'a function with no option',
        sql: 'CREATE FUNCTION app.add(a integer, b integer) RETURNS integer RETURN a + b;\n',
        rules: ['function-layout'],
        fixed: `CREATE FUNCTION app.add(a integer, b integer)
RETURNS integer
SECURITY INVOKER
RETURN a + b;
`,
    },
    {
        name: 'a procedure with a BEGIN ATOMIC body and no LANGUAGE',
        sql: 'CREATE PROCEDURE app.clear_items() BEGIN ATOMIC DELETE FROM app.items; END;\n',
        rules: ['function-layout'],
        fixed: `CREATE PROCEDURE app.clear_items()
SECURITY INVOKER
BEGIN ATOMIC DELETE FROM app.items; END;
`,
    },
    {
        // The RETURN of the first statement belongs to the body, which starts at BEGIN.
        name: 'a function whose BEGIN ATOMIC body starts with RETURN',
        sql: 'CREATE FUNCTION app.count_items() RETURNS bigint LANGUAGE sql STABLE BEGIN ATOMIC RETURN (SELECT count(*) FROM app.items); END;\n',
        rules: ['function-layout'],
        fixed: `CREATE FUNCTION app.count_items()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY INVOKER
BEGIN ATOMIC RETURN (SELECT count(*) FROM app.items); END;
`,
    },
    {
        // PostgreSQL applies SET and RESET in the order written, so RESET stays below the SET it undoes.
        name: 'a header whose RESET follows its SET across COST',
        sql: "CREATE FUNCTION app.tune() RETURNS integer LANGUAGE sql SET work_mem = '64MB' COST 10 RESET work_mem AS $$ SELECT 1 $$;\n",
        rules: ['function-layout'],
        fixed: `CREATE FUNCTION app.tune()
RETURNS integer
LANGUAGE sql
SECURITY INVOKER
COST 10
SET work_mem = '64MB'
RESET work_mem
AS $$ SELECT 1 $$;
`,
    },
    {
        // The parser blanks the psql line, so the locations of the parse tree count fewer bytes than the file holds. Bun
        // writes each letter outside ASCII in String.raw as its escape, so the letters stand in a substitution.
        name: 'a function below a psql line with non-ASCII text',
        sql: String.raw`\echo '${'Создание функций'}'
CREATE FUNCTION app.count_items() RETURNS bigint STABLE LANGUAGE sql AS $$ SELECT count(*) FROM app.items $$;
`,
        rules: ['function-layout'],
        fixed: String.raw`\echo '${'Создание функций'}'
CREATE FUNCTION app.count_items()
RETURNS bigint
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$ SELECT count(*) FROM app.items $$;
`,
    },
    {
        // The words security and support start no clause inside a type or a SET value.
        name: 'a header whose type and SET value hold clause words',
        sql: 'CREATE FUNCTION app.list_events() RETURNS SETOF security.events LANGUAGE sql STABLE SET search_path = support, public AS $$ SELECT * FROM security.events $$;\n',
        rules: ['function-layout'],
        fixed: `CREATE FUNCTION app.list_events()
RETURNS SETOF security.events
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = support, public
AS $$ SELECT * FROM security.events $$;
`,
    },
] as const;
export const FUNCTION_HEADER_PASSES = [
    {
        name: 'a function with a comment among its RETURNS TABLE columns',
        sql: `CREATE FUNCTION app.list_items()
RETURNS TABLE (
    -- The item.
    id bigint
)
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$ SELECT id FROM app.items $$;
`,
    },
    {
        name: 'a function in the order of CREATE FUNCTION, with a comment in its body',
        sql: `CREATE FUNCTION app.touch()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
    -- Keeps updated_at.
    NEW.updated_at := now();
    RETURN NEW;
END;
$$;
`,
    },
    {
        // The type rows starts no ROWS clause.
        name: 'a function that returns the rows of a type named rows',
        sql: `CREATE FUNCTION app.list_rows()
RETURNS SETOF rows
LANGUAGE sql
STABLE
SECURITY INVOKER
AS $$ SELECT * FROM app.rows $$;
`,
    },
] as const;
