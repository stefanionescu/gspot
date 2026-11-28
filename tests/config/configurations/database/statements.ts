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
        name: 'a short grant across lines',
        sql: 'GRANT SELECT\n    ON TABLE app.items\n    TO reader;\n',
        rules: ['grant-layout'],
        fixed: 'GRANT SELECT ON TABLE app.items TO reader;\n',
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
    {
        name: 'a trigger that holds a comment',
        sql: 'CREATE TRIGGER trg_items_touch BEFORE UPDATE ON app.items -- Keeps updated_at.\nFOR EACH ROW EXECUTE FUNCTION app.touch();\n',
    },
] as const;
