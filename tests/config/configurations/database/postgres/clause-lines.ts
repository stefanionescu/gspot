export const STATEMENT_COMMENT_CASES = [
    {
        name: 'a trigger, at its line comment',
        sql: `CREATE TRIGGER trg_items_touch
BEFORE UPDATE ON app.items -- Keeps updated_at.
FOR EACH ROW
EXECUTE FUNCTION app.touch();
`,
        comment: '-- Keeps updated_at.',
    },
    {
        name: 'a grant, at its block comment',
        sql: 'GRANT SELECT /* The catalog page. */ ON TABLE app.items TO reader;\n',
        comment: '/* The catalog page. */',
    },
    {
        // The header lacks SECURITY, and function-layout leaves it to the comment.
        name: 'a function header, at its line comment',
        sql: `CREATE FUNCTION app.count_items()
RETURNS bigint -- Every item counts.
LANGUAGE sql
STABLE
AS $$ SELECT count(*) FROM app.items $$;
`,
        comment: '-- Every item counts.',
    },
    {
        name: 'a function header, at its line comment after the parameters',
        sql: `CREATE FUNCTION app.count_items() -- Counts the items.
RETURNS bigint LANGUAGE sql STABLE AS $$ SELECT count(*) FROM app.items $$;
`,
        comment: '-- Counts the items.',
    },
] as const;
export const CLAUSE_LINE_CASES = [
    {
        name: 'a trigger on one line',
        sql: 'CREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items FOR EACH ROW EXECUTE FUNCTION app.touch();\n',
        rules: ['trigger-layout'],
        fixed: `CREATE TRIGGER trg_items_touch
BEFORE UPDATE ON app.items
FOR EACH ROW
EXECUTE FUNCTION app.touch();
`,
    },
    {
        name: 'a trigger with indented clause lines',
        sql: `CREATE TRIGGER trg_items_touch
    AFTER INSERT OR UPDATE OF name, price
    ON app.items
    FOR EACH ROW EXECUTE FUNCTION app.touch();
`,
        rules: ['trigger-layout'],
        fixed: `CREATE TRIGGER trg_items_touch
AFTER INSERT OR UPDATE OF name, price ON app.items
FOR EACH ROW
EXECUTE FUNCTION app.touch();
`,
    },
    {
        name: 'a trigger with WHEN, which keeps the text inside its brackets',
        sql: "CREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items FOR EACH ROW WHEN (OLD.name IS DISTINCT FROM NEW.name) EXECUTE FUNCTION app.touch('name');\n",
        rules: ['trigger-layout'],
        fixed: `CREATE TRIGGER trg_items_touch
BEFORE UPDATE ON app.items
FOR EACH ROW
WHEN (OLD.name IS DISTINCT FROM NEW.name)
EXECUTE FUNCTION app.touch('name');
`,
    },
    {
        name: 'a constraint trigger with a deferral and REFERENCING',
        sql: 'CREATE CONSTRAINT TRIGGER trg_items_check AFTER INSERT ON app.items DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION app.check_item();\nCREATE TRIGGER trg_items_audit AFTER UPDATE ON app.items REFERENCING OLD TABLE AS before_rows NEW TABLE AS after_rows FOR EACH STATEMENT EXECUTE FUNCTION app.audit();\n',
        rules: ['trigger-layout', 'trigger-layout'],
        fixed: `CREATE CONSTRAINT TRIGGER trg_items_check
AFTER INSERT ON app.items
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION app.check_item();
CREATE TRIGGER trg_items_audit
AFTER UPDATE ON app.items
REFERENCING OLD TABLE AS before_rows NEW TABLE AS after_rows
FOR EACH STATEMENT
EXECUTE FUNCTION app.audit();
`,
    },
    {
        name: 'a policy on one line',
        sql: 'CREATE POLICY reader_can_read_items ON app.items AS PERMISSIVE FOR SELECT TO reader USING (true);\n',
        rules: ['policy-layout'],
        fixed: `CREATE POLICY reader_can_read_items ON app.items
AS PERMISSIVE
FOR SELECT TO reader
USING (true);
`,
    },
    {
        name: 'an indented policy whose USING spans lines',
        sql: `CREATE POLICY editor_can_update_items ON app.items
    FOR UPDATE
    TO editor
    USING (
        EXISTS (SELECT 1 FROM app.editors AS e WHERE e.id = owner_id)
    )
    WITH CHECK (owner_id IS NOT NULL);
`,
        rules: ['policy-layout'],
        fixed: `CREATE POLICY editor_can_update_items ON app.items
FOR UPDATE TO editor
USING (
    EXISTS (SELECT 1 FROM app.editors AS e WHERE e.id = owner_id)
)
WITH CHECK (owner_id IS NOT NULL);
`,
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
        fixed: `GRANT INSERT (id, name, price),
UPDATE (name, price),
DELETE
ON TABLE app.items TO editor;
`,
    },
    {
        name: 'a grant whose comment after it passes the print width',
        sql: 'GRANT SELECT, INSERT ON TABLE app.items TO editor; -- Editors write the items of the shop.\n',
        rules: ['grant-layout'],
        fixed: `GRANT SELECT,
INSERT
ON TABLE app.items TO editor; -- Editors write the items of the shop.
`,
    },
    {
        name: 'a short grant across lines',
        sql: `GRANT SELECT
    ON TABLE app.items
    TO reader;
`,
        rules: ['grant-layout'],
        fixed: 'GRANT SELECT ON TABLE app.items TO reader;\n',
    },
    {
        // The fix keeps the CRLF line ends of the file.
        name: 'a trigger on one line of a file with CRLF line ends',
        sql: 'SELECT 1;\r\nCREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items FOR EACH ROW EXECUTE FUNCTION app.touch();\r\n',
        rules: ['trigger-layout'],
        fixed: `SELECT 1;
CREATE TRIGGER trg_items_touch
BEFORE UPDATE ON app.items
FOR EACH ROW
EXECUTE FUNCTION app.touch();
`.replaceAll('\n', '\r\n'),
    },
] as const;
export const CLAUSE_LINE_PASSES = [
    {
        name: 'a trigger with each clause on its own line',
        sql: `CREATE TRIGGER trg_items_touch
BEFORE UPDATE ON app.items
FOR EACH ROW
EXECUTE FUNCTION app.touch();
`,
    },
    {
        name: 'a policy with TO and no FOR',
        sql: `CREATE POLICY reader_can_read_items ON app.items
TO reader
USING (true);
`,
    },
    { name: 'a grant on all the tables of a schema', sql: 'GRANT SELECT ON ALL TABLES IN SCHEMA app TO reader;\n' },
    {
        name: 'a long grant with each privilege on its own line',
        sql: `GRANT INSERT (id, name, price),
UPDATE (name, price),
DELETE
ON TABLE app.items TO editor;
`,
    },
    {
        name: 'a trigger with a comment and a string that spans lines',
        sql: `CREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items -- Keeps updated_at.
FOR EACH ROW EXECUTE FUNCTION app.touch('name
price');
`,
    },
] as const;
