import { JSON_CALL_CASES } from '#tests/config/configurations/database/postgres/json-calls.ts';

// layout fix guard
// A white space character that PostgreSQL reads as part of a name, unlike the white space between tokens.
const NO_BREAK_SPACE = '\u{A0}';
// Edits of the body of BODY_EDIT_SQL that change what the body does.
export const BODY_EDIT_CASES = [
    { name: 'a string changes', written: "' (copy)'", form: "'  (copy)'" },
    { name: 'two strings merge into one', written: "'item'\n        ' copy'", form: "'item'' copy'" },
    { name: 'an escape string loses its prefix', written: String.raw`E'\t'`, form: String.raw`E '\t'` },
    { name: 'a dollar quote changes', written: '$q$NOTIFY items_copied$q$', form: '$q$NOTIFY  items_copied$q$' },
    { name: 'a dollar quote joins the word before it', written: 'EXECUTE $q$', form: 'EXECUTE$q$' },
    { name: 'two names merge into one', written: 'v_suffix text', form: 'v_suffixtext' },
    { name: 'two names merge after a letter outside ASCII', written: 'v_café text', form: 'v_cafétext' },
    { name: 'two quoted names merge into one', written: '"id" "item_id"', form: '"id""item_id"' },
    { name: 'a parameter joins the word before it', written: 'RETURN $1', form: 'RETURN$1' },
    { name: 'two operators merge into one', written: '~ ~1', form: '~~1' },
    { name: 'an operator merges with a sign', written: '# -1', form: '#-1' },
    { name: 'an operator splits in two', written: '>=', form: '> =' },
    { name: 'a name loses a no-break space', written: `(${NO_BREAK_SPACE}id`, form: '(id' },
] as const;
export const BODY_EDIT_SQL = String.raw`CREATE FUNCTION app.copy_item(p_id bigint, p_flags integer) RETURNS integer LANGUAGE plpgsql AS $$
DECLARE
    v_suffix text := ' (copy)';
    v_title text := 'item'
        ' copy';
    v_tab text := E'\t';
    v_café text := 'café';
BEGIN
    INSERT INTO app.items (id, name)
    SELECT "id" "item_id", name || v_suffix FROM app.items WHERE id = p_id;
    INSERT INTO app.tags (${NO_BREAK_SPACE}id, name) VALUES (p_id, v_title);
    EXECUTE $q$NOTIFY items_copied$q$;
    IF p_flags >= 1 THEN
        RETURN p_flags # -1;
    END IF;
    RETURN $1 & ~ ~1;
END $$;
`;
// An edit of the body of BODY_EDIT_SQL that only breaks a list across lines.
export const BODY_LAYOUT_EDIT = {
    written: '(id, name)',
    form: `(
        id,
        name
    )`,
} as const;

// list layout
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
    {
        name: 'inserted columns of a PL/pgSQL body on a line past the print width',
        sql: `CREATE FUNCTION app.add_item(p_id bigint) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO app.items (id, name, price, created_at) VALUES (p_id, 'new', 0, now());
END $$;
`,
        lines: [3],
        fixed: `CREATE FUNCTION app.add_item(p_id bigint) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO app.items (
        id,
        name,
        price,
        created_at
    ) VALUES (p_id, 'new', 0, now());
END $$;
`,
    },
    {
        name: 'inserted columns of a SQL function body that fit on one line',
        sql: `CREATE FUNCTION app.add_item(p_id bigint) RETURNS void LANGUAGE sql AS $$
    INSERT INTO app.items (
        id, name
    ) VALUES (p_id, 'new');
$$;
`,
        lines: [2],
        fixed: `CREATE FUNCTION app.add_item(p_id bigint) RETURNS void LANGUAGE sql AS $$
    INSERT INTO app.items (id, name) VALUES (p_id, 'new');
$$;
`,
    },
    {
        // The fix keeps the CRLF line ends of the file.
        name: 'inserted columns of a DO block in a file with CRLF line ends',
        sql: `DO $$
BEGIN
    INSERT INTO app.items (id, name, price, created_at) VALUES (1, 'one', 10, now());
END $$;
`.replaceAll('\n', '\r\n'),
        lines: [3],
        fixed: `DO $$
BEGIN
    INSERT INTO app.items (
        id,
        name,
        price,
        created_at
    ) VALUES (1, 'one', 10, now());
END $$;
`.replaceAll('\n', '\r\n'),
    },
    {
        // The parenthesis of the WITH query holds no list, and the column list follows the alias of the table.
        name: 'inserted columns after a WITH query that fit on one line',
        sql: `WITH moved AS (
    DELETE FROM app.old_items RETURNING id, name
)
INSERT INTO app.items AS i (
    id,
    name
) SELECT * FROM moved;
`,
        lines: [4],
        fixed: `WITH moved AS (
    DELETE FROM app.old_items RETURNING id, name
)
INSERT INTO app.items AS i (id, name) SELECT * FROM moved;
`,
    },
    {
        name: 'inserted columns after a WITH query of a PL/pgSQL body on a line past the print width',
        sql: `CREATE FUNCTION app.move_items() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    WITH moved AS (
        DELETE FROM app.old_items RETURNING id, name
    )
    INSERT INTO app.items (id, name, price) SELECT id, name, 0 FROM moved;
END $$;
`,
        lines: [6],
        fixed: `CREATE FUNCTION app.move_items() RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    WITH moved AS (
        DELETE FROM app.old_items RETURNING id, name
    )
    INSERT INTO app.items (
        id,
        name,
        price
    ) SELECT id, name, 0 FROM moved;
END $$;
`,
    },
    {
        // PostgreSQL reads the no-break space as part of the name, so the list keeps it.
        name: 'a granted column whose name starts with a no-break space',
        sql: `GRANT SELECT (
    ${NO_BREAK_SPACE}id, name
) ON TABLE app.items TO reader;
`,
        lines: [1],
        fixed: `GRANT SELECT (${NO_BREAK_SPACE}id, name) ON TABLE app.items TO reader;\n`,
    },
] as const;
// A grant, a function body, and a JSON object call, so that a frozen or exempt migration keeps the lists of each.
export const LIST_LAYOUT_KEPT_SQL = `${LIST_LAYOUT_CASES[0].sql}${LIST_LAYOUT_CASES[10].sql}${JSON_CALL_CASES[0].sql}`;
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
        name: 'a list in a function body that ends in a comment',
        sql: `CREATE FUNCTION app.add_item(p_id bigint) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO app.items (
        id, name, price -- The columns of a new item.
    ) VALUES (p_id, 'new', 0);
END $$;
`,
    },
    {
        name: 'a parameter with a type that holds a comma',
        sql: 'CREATE FUNCTION app.round(p numeric(10, 2)) RETURNS numeric LANGUAGE sql AS $$ SELECT p $$;\n',
    },
] as const;
