// comment layout
export const COMMENT_LAYOUT_CASES = [
    {
        name: 'a comment past the width',
        sql: '-- This comment is long enough to pass the comment width of forty.\nSELECT 1;\n',
        rules: ['comment-width'],
        fixed: '-- This comment is long enough to pass\n-- the comment width of forty.\nSELECT 1;\n',
    },
    {
        name: 'a list item past the width, whose lines hang under its text',
        sql: '-- - A list item that is long enough to pass the width.\nSELECT 1;\n',
        rules: ['comment-width'],
        fixed: '-- - A list item that is long enough to\n--   pass the width.\nSELECT 1;\n',
    },
    {
        name: 'a paragraph past the width before a lowercase label line',
        sql: '-- A first paragraph that runs past the comment width.\n-- note: kept on its own line.\nSELECT 1;\n',
        rules: ['comment-width'],
        fixed: '-- A first paragraph that runs past the\n-- comment width.\n-- note: kept on its own line.\nSELECT 1;\n',
    },
    {
        name: 'a paragraph past the width with characters of two code units',
        sql: '-- The points 𝑥, 𝑦, 𝑧, and 𝑤 lie in the box of each item.\nSELECT 1;\n',
        rules: ['comment-width'],
        fixed: '-- The points 𝑥, 𝑦, 𝑧, and 𝑤 lie in the\n-- box of each item.\nSELECT 1;\n',
    },
    {
        name: 'a comment that starts right after its marker',
        sql: '--One.\nSELECT 1;\n',
        rules: ['comment-space'],
        fixed: '-- One.\nSELECT 1;\n',
    },
    {
        name: 'a comment that starts after a tab',
        sql: '--\tOne.\nSELECT 1;\n',
        rules: ['comment-space'],
        fixed: '-- One.\nSELECT 1;\n',
    },
    {
        name: 'a comment past the width that starts right after its marker',
        sql: '--This comment is long enough to pass the comment width of forty.\nSELECT 1;\n',
        rules: ['comment-space', 'comment-width'],
        fixed: '-- This comment is long enough to pass\n-- the comment width of forty.\nSELECT 1;\n',
    },
    {
        name: 'a bare comment line between two comment lines',
        sql: '-- One.\n--\n-- Two.\nSELECT 1;\n',
        rules: ['empty-comment-line'],
        fixed: '-- One.\n-- Two.\nSELECT 1;\n',
    },
    {
        name: 'a comment right after a line of code',
        sql: 'SELECT 1;\n-- Two.\nSELECT 2;\n',
        rules: ['comment-spacing'],
        fixed: 'SELECT 1;\n\n-- Two.\nSELECT 2;\n',
    },
    {
        // The parse tree keeps the offsets of an ARRAY, which the guard leaves out.
        name: 'a comment after code, above an ARRAY',
        sql: 'SELECT 1;\n-- Two.\nSELECT ARRAY[1, 2];\n',
        rules: ['comment-spacing'],
        fixed: 'SELECT 1;\n\n-- Two.\nSELECT ARRAY[1, 2];\n',
    },
    {
        name: 'a comment in a function body, which needs no blank line before it',
        sql: 'CREATE FUNCTION app.f() RETURNS integer LANGUAGE plpgsql AS $$\nBEGIN\n    PERFORM 1;\n    -- A body comment that runs past the comment width.\n    RETURN 1;\nEND $$;\n',
        rules: ['comment-width'],
        fixed: 'CREATE FUNCTION app.f() RETURNS integer LANGUAGE plpgsql AS $$\nBEGIN\n    PERFORM 1;\n    -- A body comment that runs past the\n    -- comment width.\n    RETURN 1;\nEND $$;\n',
    },
    {
        name: 'a comment in a DO block',
        sql: 'DO $$\nBEGIN\n    PERFORM 1;\n    -- A body comment that runs past the comment width.\n    PERFORM 2;\nEND $$;\n',
        rules: ['comment-width'],
        fixed: 'DO $$\nBEGIN\n    PERFORM 1;\n    -- A body comment that runs past the\n    -- comment width.\n    PERFORM 2;\nEND $$;\n',
    },
] as const;
export const COMMENT_LAYOUT_PASSES = [
    {
        name: 'a banner wider than the width',
        sql: '-- ============================================================================\n-- Tables\n-- ============================================================================\n\nSELECT 1;\n',
    },
    {
        name: 'a comment after a line that opens a bracket',
        sql: 'CREATE TABLE app.items (\n    -- The key.\n    id bigint\n);\n',
    },
    { name: 'a word longer than the width', sql: '-- https://example.com/a/long/path/that/cannot/wrap\nSELECT 1;\n' },
    { name: 'a trailing comment past the width', sql: 'SELECT 1; -- A trailing comment that runs past the width.\n' },
    { name: 'a comment whose text two spaces indent', sql: '--  Two spaces indent this text.\nSELECT 1;\n' },
    {
        name: 'a banner line that starts right after its marker',
        sql: '--==========\n-- Tables\n--==========\n\nSELECT 1;\n',
    },
    {
        name: 'a comment after the last line of a block comment',
        sql: '/* A block\n   comment. */\n-- A line comment.\nSELECT 1;\n',
    },
    {
        name: 'the text of COMMENT ON in a dollar quote',
        sql: 'COMMENT ON TABLE app.items IS $$\n-- One.\n--\n-- This stored line is long enough to pass the comment width.\n$$;\n',
    },
    {
        name: 'the command of a cron job in a dollar quote',
        sql: "SELECT cron.schedule('sweep', '* * * * *', $$\n-- One.\n--\n-- This command line is long enough to pass the comment width.\nSELECT 1;\n$$);\n",
    },
    {
        name: 'a string that spans lines in a function body',
        sql: "CREATE FUNCTION app.note() RETURNS text LANGUAGE plpgsql AS $$\nBEGIN\n    RETURN '\n-- One.\n--\n-- This returned line is long enough to pass the comment width.\n';\nEND $$;\n",
    },
    {
        name: 'a dollar quote inside a function body',
        sql: 'CREATE FUNCTION app.sweep() RETURNS void LANGUAGE plpgsql AS $$\nBEGIN\n    EXECUTE $q$\n-- One.\n--\n-- This query line is long enough to pass the comment width.\nSELECT 1\n$q$;\nEND $$;\n',
    },
] as const;

// statement layout
export const STATEMENT_LAYOUT_CASES = [
    {
        name: 'a trigger on one line',
        sql: 'CREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items FOR EACH ROW EXECUTE FUNCTION app.touch();\n',
        rules: ['trigger-layout'],
        fixed: 'CREATE TRIGGER trg_items_touch\nBEFORE UPDATE ON app.items\nFOR EACH ROW\nEXECUTE FUNCTION app.touch();\n',
    },
    {
        name: 'a trigger with indented clause lines',
        sql: 'CREATE TRIGGER trg_items_touch\n    AFTER INSERT OR UPDATE OF name, price\n    ON app.items\n    FOR EACH ROW EXECUTE FUNCTION app.touch();\n',
        rules: ['trigger-layout'],
        fixed: 'CREATE TRIGGER trg_items_touch\nAFTER INSERT OR UPDATE OF name, price ON app.items\nFOR EACH ROW\nEXECUTE FUNCTION app.touch();\n',
    },
    {
        name: 'a trigger with WHEN, which keeps the text inside its brackets',
        sql: "CREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name) EXECUTE FUNCTION app.touch('name');\n",
        rules: ['trigger-layout'],
        fixed: "CREATE TRIGGER trg_items_touch\nBEFORE UPDATE ON app.items\nFOR EACH ROW\nWHEN (OLD.name IS DISTINCT FROM NEW.name)\nEXECUTE FUNCTION app.touch('name');\n",
    },
    {
        name: 'a constraint trigger with a deferral and REFERENCING',
        sql: 'CREATE CONSTRAINT TRIGGER trg_items_check AFTER INSERT ON app.items DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION app.check_item();\nCREATE TRIGGER trg_items_audit AFTER UPDATE ON app.items REFERENCING OLD TABLE AS before_rows NEW TABLE AS after_rows FOR EACH STATEMENT EXECUTE FUNCTION app.audit();\n',
        rules: ['trigger-layout', 'trigger-layout'],
        fixed: 'CREATE CONSTRAINT TRIGGER trg_items_check\nAFTER INSERT ON app.items\nDEFERRABLE INITIALLY DEFERRED\nFOR EACH ROW\nEXECUTE FUNCTION app.check_item();\nCREATE TRIGGER trg_items_audit\nAFTER UPDATE ON app.items\nREFERENCING OLD TABLE AS before_rows NEW TABLE AS after_rows\nFOR EACH STATEMENT\nEXECUTE FUNCTION app.audit();\n',
    },
    {
        name: 'a policy on one line',
        sql: 'CREATE POLICY reader_can_read_items ON app.items AS PERMISSIVE FOR SELECT TO reader USING (true);\n',
        rules: ['policy-layout'],
        fixed: 'CREATE POLICY reader_can_read_items ON app.items\nAS PERMISSIVE\nFOR SELECT TO reader\nUSING (true);\n',
    },
    {
        name: 'an indented policy whose USING spans lines',
        sql: 'CREATE POLICY editor_can_update_items ON app.items\n    FOR UPDATE\n    TO editor\n    USING (\n        EXISTS (SELECT 1 FROM app.editors AS e WHERE e.id = owner_id)\n    )\n    WITH CHECK (owner_id IS NOT NULL);\n',
        rules: ['policy-layout'],
        fixed: 'CREATE POLICY editor_can_update_items ON app.items\nFOR UPDATE TO editor\nUSING (\n    EXISTS (SELECT 1 FROM app.editors AS e WHERE e.id = owner_id)\n)\nWITH CHECK (owner_id IS NOT NULL);\n',
    },
    {
        name: 'a grant on two tables',
        sql: 'GRANT SELECT ON TABLE app.items, app.orders TO reader;\n',
        rules: ['grant-object'],
        fixed: 'GRANT SELECT ON TABLE app.items TO reader;\nGRANT SELECT ON TABLE app.orders TO reader;\n',
    },
    {
        name: 'a revoke on two functions',
        sql: 'REVOKE ALL ON FUNCTION app.a(integer), app.b() FROM public;\n',
        rules: ['grant-object'],
        fixed: 'REVOKE ALL ON FUNCTION app.a(integer) FROM public;\nREVOKE ALL ON FUNCTION app.b() FROM public;\n',
    },
    {
        name: 'a grant past the print width',
        sql: 'GRANT INSERT (id, name, price), UPDATE (name, price), DELETE ON TABLE app.items TO editor;\n',
        rules: ['grant-layout'],
        fixed: 'GRANT INSERT (id, name, price),\nUPDATE (name, price),\nDELETE\nON TABLE app.items TO editor;\n',
    },
    {
        name: 'a grant whose comment after it passes the print width',
        sql: 'GRANT SELECT, INSERT ON TABLE app.items TO editor; -- Editors write the items of the shop.\n',
        rules: ['grant-layout'],
        fixed: 'GRANT SELECT,\nINSERT\nON TABLE app.items TO editor; -- Editors write the items of the shop.\n',
    },
    {
        name: 'a short grant across lines',
        sql: 'GRANT SELECT\n    ON TABLE app.items\n    TO reader;\n',
        rules: ['grant-layout'],
        fixed: 'GRANT SELECT ON TABLE app.items TO reader;\n',
    },
    {
        // The parse tree keeps the offsets of an IN list, which the guard leaves out.
        name: 'a short CHECK whose IN list moves',
        sql: "CREATE TABLE app.items (\n    kind text CHECK (\n        kind IN ('a', 'b')\n    )\n);\n",
        rules: ['check-layout'],
        fixed: "CREATE TABLE app.items (\n    kind text CHECK (kind IN ('a', 'b'))\n);\n",
    },
    {
        name: 'a short CHECK across lines',
        sql: 'CREATE TABLE app.items (\n    price numeric CHECK (\n        price > 0\n        AND price < 1000\n    )\n);\n',
        rules: ['check-layout'],
        fixed: 'CREATE TABLE app.items (\n    price numeric CHECK (price > 0 AND price < 1000)\n);\n',
    },
    {
        name: 'a long CHECK on one line',
        sql: "ALTER TABLE app.items ADD CONSTRAINT items_name_check CHECK (length(name) > 0 AND length(name) < 200 OR name = 'none');\n",
        rules: ['check-layout'],
        fixed: "ALTER TABLE app.items ADD CONSTRAINT items_name_check CHECK (\n    length(name) > 0\n    AND length(name) < 200\n    OR name = 'none'\n);\n",
    },
    {
        name: 'a long CHECK whose BETWEEN keeps its AND',
        sql: 'CREATE TABLE app.items (\n    price numeric,\n    count integer,\n    CONSTRAINT items_check CHECK (price BETWEEN 0 AND 1000 AND count BETWEEN 1 AND 100)\n);\n',
        rules: ['check-layout'],
        fixed: 'CREATE TABLE app.items (\n    price numeric,\n    count integer,\n    CONSTRAINT items_check CHECK (\n        price BETWEEN 0 AND 1000\n        AND count BETWEEN 1 AND 100\n    )\n);\n',
    },
    {
        // SQLFluff breaks a line past the width, so a condition that does not fit keeps its own lines.
        name: 'a long CHECK with a condition past the width',
        sql: "CREATE TABLE app.items (\n    kind text,\n    note text,\n    CONSTRAINT items_check CHECK (kind IS NOT NULL AND (\n        note IS NULL\n        OR (char_length(note) BETWEEN 1 AND 1000 AND note !~ '[0-9]{4,}')\n    ))\n);\n",
        rules: ['check-layout'],
        fixed: "CREATE TABLE app.items (\n    kind text,\n    note text,\n    CONSTRAINT items_check CHECK (\n        kind IS NOT NULL\n        AND (\n            note IS NULL\n            OR (char_length(note) BETWEEN 1 AND 1000 AND note !~ '[0-9]{4,}')\n        )\n    )\n);\n",
    },
    {
        name: 'a long CHECK whose nested CASE holds AND and OR',
        sql: 'CREATE TABLE app.items (\n    price numeric,\n    CONSTRAINT items_check CHECK (CASE WHEN sale THEN CASE WHEN free THEN price = 0 END OR price < 10 END AND price IS NOT NULL)\n);\n',
        rules: ['check-layout'],
        fixed: 'CREATE TABLE app.items (\n    price numeric,\n    CONSTRAINT items_check CHECK (\n        CASE WHEN sale THEN CASE WHEN free THEN price = 0 END OR price < 10 END\n        AND price IS NOT NULL\n    )\n);\n',
    },
    {
        name: 'a long CHECK with a CASE between BETWEEN and its AND',
        sql: 'CREATE TABLE app.items (\n    price numeric,\n    CONSTRAINT items_check CHECK (price BETWEEN CASE WHEN sale THEN 0 ELSE 1 END AND 100 AND price IS NOT NULL)\n);\n',
        rules: ['check-layout'],
        fixed: 'CREATE TABLE app.items (\n    price numeric,\n    CONSTRAINT items_check CHECK (\n        price BETWEEN CASE WHEN sale THEN 0 ELSE 1 END AND 100\n        AND price IS NOT NULL\n    )\n);\n',
    },
    {
        name: 'a CHECK with one long condition',
        sql: "CREATE DOMAIN app.code AS text CHECK (VALUE ~ '^[A-Z]{3}-[0-9]{4}-[A-Z]{2}-[0-9]{6}-[A-Z0-9]{8}$');\n",
        rules: ['check-layout'],
        fixed: "CREATE DOMAIN app.code AS text CHECK (\n    VALUE ~ '^[A-Z]{3}-[0-9]{4}-[A-Z]{2}-[0-9]{6}-[A-Z0-9]{8}$'\n);\n",
    },
    {
        name: 'one row beside its INSERT',
        sql: "INSERT INTO app.items (id, name) VALUES (1, 'one');\n",
        rules: ['values-layout'],
        fixed: "INSERT INTO app.items (id, name)\nVALUES (1, 'one');\n",
    },
    {
        name: 'packed rows',
        sql: "INSERT INTO app.items (id, name) VALUES (1, 'one'), (2, 'two');\n",
        rules: ['values-layout'],
        fixed: "INSERT INTO app.items (id, name)\nVALUES\n(1, 'one'),\n(2, 'two');\n",
    },
    {
        name: 'indented rows',
        sql: "INSERT INTO app.items (id, name)\nVALUES\n    (1, 'one'),\n    (2, 'two');\n",
        rules: ['values-layout'],
        fixed: "INSERT INTO app.items (id, name)\nVALUES\n(1, 'one'),\n(2, 'two');\n",
    },
    {
        name: 'one row past the print width',
        sql: "INSERT INTO app.items (id, name, note) VALUES (1, 'one', 'a note that is long enough to pass the print width of the file');\n",
        rules: ['values-layout'],
        fixed: "INSERT INTO app.items (id, name, note)\nVALUES (\n    1,\n    'one',\n    'a note that is long enough to pass the print width of the file'\n);\n",
    },
    {
        name: 'one row past the print width, whose ARRAY keeps its commas',
        sql: "INSERT INTO app.items (id, tags, note) VALUES (1, ARRAY['alpha', 'beta', 'gamma', 'delta'], 'a note long enough to push this row past the width of the file');\n",
        rules: ['values-layout'],
        fixed: "INSERT INTO app.items (id, tags, note)\nVALUES (\n    1,\n    ARRAY['alpha', 'beta', 'gamma', 'delta'],\n    'a note long enough to push this row past the width of the file'\n);\n",
    },
    {
        name: 'a long row among short ones, before ON CONFLICT',
        sql: "INSERT INTO app.items (id, name, note) VALUES (1, 'one', 'short'), (2, 'two', 'a note that is long enough to pass the print width of the migration file'), (3, 'three', 'short') ON CONFLICT (id) DO NOTHING;\n",
        rules: ['values-layout'],
        fixed: "INSERT INTO app.items (id, name, note)\nVALUES\n(1, 'one', 'short'),\n(\n    2,\n    'two',\n    'a note that is long enough to pass the print width of the migration file'\n),\n(3, 'three', 'short') ON CONFLICT (id) DO NOTHING;\n",
    },
] as const;
export const STATEMENT_LAYOUT_PASSES = [
    {
        name: 'a trigger with each clause on its own line',
        sql: 'CREATE TRIGGER trg_items_touch\nBEFORE UPDATE ON app.items\nFOR EACH ROW\nEXECUTE FUNCTION app.touch();\n',
    },
    {
        name: 'a policy with TO and no FOR',
        sql: 'CREATE POLICY reader_can_read_items ON app.items\nTO reader\nUSING (true);\n',
    },
    { name: 'a grant on all the tables of a schema', sql: 'GRANT SELECT ON ALL TABLES IN SCHEMA app TO reader;\n' },
    {
        name: 'a long grant with each privilege on its own line',
        sql: 'GRANT INSERT (id, name, price),\nUPDATE (name, price),\nDELETE\nON TABLE app.items TO editor;\n',
    },
    {
        name: 'a short CHECK in a table that holds a comment',
        sql: 'CREATE TABLE app.items (\n    -- The price in cents.\n    price integer CHECK (price > 0)\n);\n',
    },
    {
        name: 'a CHECK that holds a comment',
        sql: 'CREATE TABLE app.items (\n    price integer CHECK (\n        price > 0 -- Free items have no row.\n    )\n);\n',
    },
    { name: 'rows flush left', sql: "INSERT INTO app.items (id, name)\nVALUES\n(1, 'one'),\n(2, 'two');\n" },
    {
        name: 'a value that spans lines',
        sql: "INSERT INTO app.patterns (pattern)\nVALUES ('^[a-z]+' ||\n    '[0-9]+$');\n",
    },
    {
        name: 'a trigger that holds a comment',
        sql: 'CREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items -- Keeps updated_at.\nFOR EACH ROW EXECUTE FUNCTION app.touch();\n',
    },
] as const;
