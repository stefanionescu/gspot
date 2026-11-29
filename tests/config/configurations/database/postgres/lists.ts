export const LIST_LAYOUT_CASES = [
    {
        name: 'granted columns packed on one line of a broken list',
        sql: `GRANT INSERT (
    id, name, price, created_at
) ON TABLE app.items TO editor;
`,
        lines: [1],
        fixed: `GRANT INSERT (
    id,
    name,
    price,
    created_at
) ON TABLE app.items TO editor;
`,
    },
    {
        name: 'granted columns on a line past the print width',
        sql: 'GRANT SELECT (id, name, price, created_at) ON TABLE app.items TO reader;\n',
        lines: [1],
        fixed: `GRANT SELECT (
    id,
    name,
    price,
    created_at
) ON TABLE app.items TO reader;
`,
    },
    {
        name: 'a packed list that fits on one line at the print width',
        sql: `GRANT INSERT (
    id, name, price
) ON TABLE app.items TO editor;
`,
        lines: [1],
        fixed: 'GRANT INSERT (id, name, price) ON TABLE app.items TO editor;\n',
    },
    {
        name: 'a list with one item per line that fits on one line',
        sql: `GRANT SELECT (
    id,
    name
) ON TABLE app.items TO reader;
`,
        lines: [1],
        fixed: 'GRANT SELECT (id, name) ON TABLE app.items TO reader;\n',
    },
    {
        name: 'inserted columns that fit on one line',
        sql: `INSERT INTO app.items (
    id, name
) VALUES (1, 'one');
`,
        lines: [1],
        fixed: "INSERT INTO app.items (id, name) VALUES (1, 'one');\n",
    },
    {
        name: 'function parameters on a line past the print width',
        sql: 'CREATE FUNCTION app.price(p_id uuid, p_count integer) RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\n',
        lines: [1],
        fixed: `CREATE FUNCTION app.price(
    p_id uuid,
    p_count integer
) RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;
`,
    },
    {
        name: 'parameters that end in a string default',
        sql: "CREATE FUNCTION app.label(p_id uuid, p_sort text DEFAULT 'recent') RETURNS text LANGUAGE sql AS $$ SELECT p_sort $$;\n",
        lines: [1],
        fixed: `CREATE FUNCTION app.label(
    p_id uuid,
    p_sort text DEFAULT 'recent'
) RETURNS text LANGUAGE sql AS $$ SELECT p_sort $$;
`,
    },
    {
        name: 'parameters with an ARRAY default that holds a comma',
        sql: 'CREATE FUNCTION app.pick(p_ids integer[] DEFAULT ARRAY[1, 2], p_name text) RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\n',
        lines: [1],
        fixed: `CREATE FUNCTION app.pick(
    p_ids integer[] DEFAULT ARRAY[1, 2],
    p_name text
) RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;
`,
    },
    {
        name: 'argument types packed in a revoke past the print width',
        sql: `REVOKE ALL ON FUNCTION app.due(
    timestamptz, timestamptz
) FROM public;
`,
        lines: [1],
        fixed: `REVOKE ALL ON FUNCTION app.due(
    timestamptz,
    timestamptz
) FROM public;
`,
    },
    {
        // The first list breaks, and the line after it fits.
        name: 'two column lists on a line past the print width',
        sql: 'GRANT INSERT (id, name), UPDATE (name, price) ON TABLE app.items TO editor;\n',
        lines: [1],
        fixed: `GRANT INSERT (
    id,
    name
), UPDATE (name, price) ON TABLE app.items TO editor;
`,
    },
] as const;
export const LIST_LAYOUT_PASSES = [
    { name: 'a short list on one line', sql: 'GRANT SELECT (id, name) ON TABLE app.items TO reader;\n' },
    {
        name: 'parameters one per line that end in string defaults',
        sql: `CREATE FUNCTION app.label(
    p_sort text DEFAULT 'recent',
    p_tags text[] DEFAULT '{}'
) RETURNS text LANGUAGE sql AS $$ SELECT p_sort $$;
`,
    },
    {
        name: 'a list that holds a comment',
        sql: `GRANT INSERT (
    id, -- The key.
    name, price
) ON TABLE app.items TO editor;
`,
    },
    {
        name: 'a parameter with a type that holds a comma',
        sql: 'CREATE FUNCTION app.round(p numeric(10, 2)) RETURNS numeric LANGUAGE sql AS $$ SELECT p $$;\n',
    },
] as const;
