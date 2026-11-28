// banners
const BANNER_LINE = `-- ${'='.repeat(76)}`;

// grant order
const GRANTS_BANNER = `${BANNER_LINE}\n-- Grants\n${BANNER_LINE}\n\n`;
const PRICED_TABLE_SQL = `${BANNER_LINE}\n-- Tables\n${BANNER_LINE}\n\nCREATE TABLE app.items (id uuid, name text, price int);\n\n`;
export const GRANT_ORDER_CASES = [
    {
        name: 'a function revoke below a function grant',
        migrations: [
            `${GRANTS_BANNER}GRANT EXECUTE ON FUNCTION app.one() TO reader;\n\nREVOKE ALL ON FUNCTION app.two() FROM public;\n`,
        ],
        findings: [{ rule: 'grant-order', text: 'app.two' }],
    },
    {
        name: 'a table grant below a function revoke',
        migrations: [
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.one() FROM public;\n\nGRANT SELECT ON TABLE app.items TO reader;\n`,
        ],
        findings: [{ rule: 'grant-order', text: 'GRANT SELECT' }],
    },
    {
        name: 'privileges of one grant out of order',
        migrations: [`${GRANTS_BANNER}GRANT UPDATE, SELECT ON TABLE app.items TO editor;\n`],
        findings: [{ rule: 'privilege-order', text: 'GRANT UPDATE, SELECT' }],
    },
    {
        name: 'a grant on a table below a grant whose first privilege comes later',
        migrations: [
            `${GRANTS_BANNER}GRANT UPDATE (name) ON TABLE app.items TO editor;\nGRANT SELECT ON TABLE app.items TO editor;\n`,
        ],
        findings: [{ rule: 'privilege-order', text: 'GRANT SELECT' }],
    },
    {
        name: 'columns out of the order of their table',
        migrations: [`${PRICED_TABLE_SQL}${GRANTS_BANNER}GRANT SELECT (name, id) ON TABLE app.items TO reader;\n`],
        findings: [{ rule: 'column-order', text: 'GRANT SELECT (name, id)' }],
    },
    {
        name: 'columns out of the order of a table from another migration',
        migrations: [PRICED_TABLE_SQL, `${GRANTS_BANNER}GRANT UPDATE (price, name) ON TABLE app.items TO editor;\n`],
        findings: [{ rule: 'column-order', text: 'GRANT UPDATE (price, name)' }],
    },
    {
        name: 'a revoke shorter than the one above it',
        migrations: [
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.longer_name() FROM public;\nREVOKE ALL ON FUNCTION app.a() FROM public;\n`,
        ],
        findings: [{ rule: 'length-order', text: 'app.a()' }],
    },
] as const;
export const GRANT_RUNS_SORTED_SQL = `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.a() FROM public;
REVOKE ALL ON FUNCTION app.longer_name() FROM public;
-- The readers call these.
REVOKE ALL ON FUNCTION app.b() FROM public;
REVOKE ALL ON FUNCTION app.middle(
    integer
) FROM public;
`;
export const GRANT_RUNS_SQL = `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.longer_name() FROM public;
REVOKE ALL ON FUNCTION app.a() FROM public;
-- The readers call these.
REVOKE ALL ON FUNCTION app.middle(
    integer
) FROM public;
REVOKE ALL ON FUNCTION app.b() FROM public;
`;
export const GRANT_ORDER_PASSES = [
    {
        name: 'a Grants section in order',
        migrations: [
            `${PRICED_TABLE_SQL}${GRANTS_BANNER}GRANT USAGE ON SCHEMA app TO reader;\n\nGRANT SELECT (id, name) ON TABLE app.items TO reader;\nGRANT SELECT, UPDATE (name, price) ON TABLE app.items TO editor;\n\nREVOKE ALL ON FUNCTION app.a() FROM public;\nREVOKE ALL ON FUNCTION app.bb() FROM public;\n\nGRANT EXECUTE ON FUNCTION app.a() TO reader;\n`,
        ],
    },
    {
        name: 'a comment that splits a run',
        migrations: [
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.longer_name() FROM public;\n-- The readers call this one.\nREVOKE ALL ON FUNCTION app.a() FROM public;\n`,
        ],
    },
    {
        name: 'a revoke on several lines measured as one line',
        migrations: [
            `${GRANTS_BANNER}REVOKE ALL ON FUNCTION app.a() FROM public;\nREVOKE ALL ON FUNCTION app.bb(\n    integer\n) FROM public;\n`,
        ],
    },
] as const;

// policy names
export const POLICY_NAME_CASES = [
    {
        name: 'a role, its action, and the table it guards',
        sql: 'CREATE POLICY shopper_can_read_orders ON app.orders FOR SELECT TO shopper USING (true);\n',
        reported: false,
    },
    {
        name: 'user for the authenticated role on a FOR ALL policy',
        sql: 'CREATE POLICY user_can_manage_cards ON app.cards FOR ALL TO authenticated USING (true);\n',
        reported: false,
    },
    {
        name: 'the authenticated role written as itself',
        sql: 'CREATE POLICY authenticated_can_update_profiles ON app.profiles FOR UPDATE TO authenticated USING (true);\n',
        reported: false,
    },
    {
        name: 'two roles joined in the order of TO',
        sql: 'CREATE POLICY shopper_and_reader_can_read_orders ON app.orders FOR SELECT TO shopper, reader USING (true);\n',
        reported: false,
    },
    {
        name: 'a name without the template',
        sql: 'CREATE POLICY reads_orders ON app.orders FOR SELECT TO shopper USING (true);\n',
        reported: true,
    },
    {
        name: 'an action that the command does not take',
        sql: 'CREATE POLICY shopper_can_write_orders ON app.orders FOR SELECT TO shopper USING (true);\n',
        reported: true,
    },
    {
        name: 'a role that the policy does not name',
        sql: 'CREATE POLICY reader_can_read_orders ON app.orders FOR SELECT TO shopper USING (true);\n',
        reported: true,
    },
    {
        name: 'one of two roles',
        sql: 'CREATE POLICY shopper_can_read_orders ON app.orders FOR SELECT TO shopper, reader USING (true);\n',
        reported: true,
    },
] as const;

// sections
export const CHECKED_TABLE_SQL = `${BANNER_LINE}
-- Check functions
${BANNER_LINE}

CREATE FUNCTION app.is_short(p text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT length(p) < 10 $$;

${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (id uuid, name text CHECK (app.is_short(name)));
`;
export const DATA_SECTIONS_SQL = `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (id uuid PRIMARY KEY, name text);

${BANNER_LINE}
-- Grants
${BANNER_LINE}

GRANT SELECT ON TABLE app.items TO reader;

${BANNER_LINE}
-- Rows
${BANNER_LINE}

INSERT INTO app.items (id, name) VALUES ('0190a0a0-0000-7000-8000-000000000000', 'one');

${BANNER_LINE}
-- Buckets
${BANNER_LINE}

INSERT INTO storage.buckets (id, name) VALUES ('files', 'files');

${BANNER_LINE}
-- Cron
${BANNER_LINE}

SELECT cron.schedule('sweep', '0 * * * *', 'SELECT 1');

${BANNER_LINE}
-- Data API
${BANNER_LINE}

NOTIFY pgrst, 'reload schema';
`;
export const ORDERED_MIGRATION_SQL = `${BANNER_LINE}
-- Migration: 1_layout.sql
${BANNER_LINE}
-- Purpose: Creates the items, the functions that read them, and their grants.
${BANNER_LINE}

SET lock_timeout = '10s';
SET statement_timeout = '60s';

${BANNER_LINE}
-- Schema
${BANNER_LINE}

CREATE SCHEMA app;

${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (
    id uuid PRIMARY KEY,
    -- The name that the page shows.
    name text
);

${BANNER_LINE}
-- Internal functions: Text
${BANNER_LINE}

CREATE FUNCTION app.trim_name(p text) RETURNS text LANGUAGE sql IMMUTABLE SET search_path = '' AS $$ SELECT trim(p) $$;

${BANNER_LINE}
-- Internal functions: Time
${BANNER_LINE}

CREATE FUNCTION app.today() RETURNS date LANGUAGE sql STABLE SET search_path = '' AS $$ SELECT current_date $$;

${BANNER_LINE}
-- Trigger functions
${BANNER_LINE}

CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$ BEGIN RETURN NEW; END $$;

${BANNER_LINE}
-- Indexes
${BANNER_LINE}

CREATE INDEX items_name_idx ON app.items (name);

${BANNER_LINE}
-- Triggers
${BANNER_LINE}

CREATE TRIGGER items_touch BEFORE UPDATE ON app.items FOR EACH ROW EXECUTE FUNCTION app.touch();

${BANNER_LINE}
-- Row Level Security
${BANNER_LINE}

ALTER TABLE app.items ENABLE ROW LEVEL SECURITY;
CREATE POLICY reader_can_read_items ON app.items FOR SELECT TO reader USING (true);

${BANNER_LINE}
-- Grants
${BANNER_LINE}

GRANT SELECT ON TABLE app.items TO reader;
REVOKE ALL ON FUNCTION app.today() FROM public;
`;
export const SECTION_CASES = [
    {
        name: 'a banner line of another width',
        sql: `-- ${'='.repeat(70)}\n-- Tables\n-- ${'='.repeat(70)}\n\nCREATE TABLE app.items (id uuid);\n`,
        findings: [{ rule: 'section-banner', text: '-- Tables' }],
    },
    {
        name: 'a title that names no section',
        sql: `${BANNER_LINE}\n-- API functions\n${BANNER_LINE}\n\nCREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n`,
        findings: [{ rule: 'section-banner', text: '-- API functions' }],
    },
    {
        name: 'a banner of two title lines',
        sql: `${BANNER_LINE}\n-- Tables\n-- and more\n${BANNER_LINE}\n\nCREATE TABLE app.items (id uuid);\n`,
        findings: [{ rule: 'section-banner', text: '-- Tables' }],
    },
    {
        name: 'Indexes above Internal functions',
        sql: `${BANNER_LINE}\n-- Tables\n${BANNER_LINE}\n\nCREATE TABLE app.items (id uuid);\n\n${BANNER_LINE}\n-- Indexes\n${BANNER_LINE}\n\nCREATE INDEX items_id_idx ON app.items (id);\n\n${BANNER_LINE}\n-- Internal functions\n${BANNER_LINE}\n\nCREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n`,
        findings: [{ rule: 'section-order', text: '-- Internal functions' }],
    },
    {
        name: 'a topic away from the other topics of its section',
        sql: `${BANNER_LINE}\n-- Internal functions: Text\n${BANNER_LINE}\n\nCREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n\n${BANNER_LINE}\n-- Trigger functions\n${BANNER_LINE}\n\nCREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;\n\n${BANNER_LINE}\n-- Internal functions: Time\n${BANNER_LINE}\n\nCREATE FUNCTION app.two() RETURNS int LANGUAGE sql AS $$ SELECT 2 $$;\n`,
        findings: [{ rule: 'section-order', text: '-- Internal functions: Time' }],
    },
    {
        name: 'a section without statements',
        sql: `${BANNER_LINE}\n-- Tables\n${BANNER_LINE}\n\nCREATE TABLE app.items (id uuid);\n\n${BANNER_LINE}\n-- Views\n${BANNER_LINE}\n\n${BANNER_LINE}\n-- Indexes\n${BANNER_LINE}\n\nCREATE INDEX items_id_idx ON app.items (id);\n`,
        findings: [{ rule: 'empty-section', text: '-- Views' }],
    },
    {
        name: 'an index under Tables',
        sql: `${BANNER_LINE}\n-- Tables\n${BANNER_LINE}\n\nCREATE TABLE app.items (id uuid);\nCREATE INDEX items_id_idx ON app.items (id);\n`,
        findings: [{ rule: 'misplaced-statement', text: 'CREATE INDEX' }],
    },
    {
        name: 'a trigger function under Internal functions',
        sql: `${BANNER_LINE}\n-- Internal functions\n${BANNER_LINE}\n\nCREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;\n`,
        findings: [{ rule: 'misplaced-statement', text: 'CREATE FUNCTION' }],
    },
    {
        name: 'a function under Trigger functions that returns no trigger',
        sql: `${BANNER_LINE}\n-- Trigger functions\n${BANNER_LINE}\n\nCREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n`,
        findings: [{ rule: 'misplaced-statement', text: 'CREATE FUNCTION' }],
    },
    {
        name: 'a row inserted under Tables',
        sql: `${BANNER_LINE}\n-- Tables\n${BANNER_LINE}\n\nCREATE TABLE app.config (id int);\nINSERT INTO app.config (id) VALUES (1);\n`,
        findings: [{ rule: 'misplaced-statement', text: 'INSERT INTO' }],
    },
    {
        name: 'a statement above the first banner',
        sql: `CREATE SCHEMA app;\n\n${BANNER_LINE}\n-- Tables\n${BANNER_LINE}\n\nCREATE TABLE app.items (id uuid);\n`,
        findings: [{ rule: 'misplaced-statement', text: 'CREATE SCHEMA' }],
    },
    {
        name: 'a check function that no table calls',
        sql: `${BANNER_LINE}\n-- Check functions\n${BANNER_LINE}\n\nCREATE FUNCTION app.is_short(p text) RETURNS boolean LANGUAGE sql AS $$ SELECT length(p) < 10 $$;\n\n${BANNER_LINE}\n-- Tables\n${BANNER_LINE}\n\nCREATE TABLE app.items (id uuid, name text);\n`,
        findings: [{ rule: 'check-function', text: 'CREATE FUNCTION' }],
    },
    {
        name: 'a change to a table that the migration creates',
        sql: `${BANNER_LINE}\n-- Tables\n${BANNER_LINE}\n\nCREATE TABLE app.items (id uuid);\nALTER TABLE app.items ADD CONSTRAINT items_id_key UNIQUE (id);\n`,
        findings: [{ rule: 'table-alteration', text: 'ADD CONSTRAINT' }],
    },
    {
        name: 'row level security turned on after a policy',
        sql: `${BANNER_LINE}\n-- Tables\n${BANNER_LINE}\n\nCREATE TABLE app.items (id uuid);\n\n${BANNER_LINE}\n-- Row Level Security\n${BANNER_LINE}\n\nCREATE POLICY reader_can_read_items ON app.items FOR SELECT TO reader USING (true);\nALTER TABLE app.items ENABLE ROW LEVEL SECURITY;\n`,
        findings: [{ rule: 'row-security-order', text: 'ENABLE ROW LEVEL SECURITY' }],
    },
    {
        name: 'policies out of the order of their tables',
        sql: `${BANNER_LINE}\n-- Tables\n${BANNER_LINE}\n\nCREATE TABLE app.alpha (id uuid);\nCREATE TABLE app.beta (id uuid);\n\n${BANNER_LINE}\n-- Row Level Security\n${BANNER_LINE}\n\nALTER TABLE app.alpha ENABLE ROW LEVEL SECURITY;\nALTER TABLE app.beta ENABLE ROW LEVEL SECURITY;\nCREATE POLICY reader_can_read_beta ON app.beta FOR SELECT TO reader USING (true);\nCREATE POLICY reader_can_read_alpha ON app.alpha FOR SELECT TO reader USING (true);\n`,
        findings: [{ rule: 'row-security-order', text: 'reader_can_read_alpha' }],
    },
    {
        name: 'a migration without banners',
        sql: `SET lock_timeout = '10s';\nCREATE SCHEMA app;\nCREATE TABLE app.items (id uuid);\n`,
        findings: [{ rule: 'misplaced-statement', text: 'CREATE SCHEMA' }],
    },
] as const;
