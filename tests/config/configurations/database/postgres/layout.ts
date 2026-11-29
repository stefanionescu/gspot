// banners
export const BANNER_LINE = `-- ${'='.repeat(76)}`;

// list layout
export const LIST_LAYOUT_CASES = [
    {
        name: 'granted columns packed on one line of a broken list',
        sql: 'GRANT INSERT (\n    id, name, price, created_at\n) ON TABLE app.items TO editor;\n',
        lines: [1],
        fixed: 'GRANT INSERT (\n    id,\n    name,\n    price,\n    created_at\n) ON TABLE app.items TO editor;\n',
    },
    {
        name: 'granted columns on a line past the print width',
        sql: 'GRANT SELECT (id, name, price, created_at) ON TABLE app.items TO reader;\n',
        lines: [1],
        fixed: 'GRANT SELECT (\n    id,\n    name,\n    price,\n    created_at\n) ON TABLE app.items TO reader;\n',
    },
    {
        name: 'a packed list that fits on one line at the print width',
        sql: 'GRANT INSERT (\n    id, name, price\n) ON TABLE app.items TO editor;\n',
        lines: [1],
        fixed: 'GRANT INSERT (id, name, price) ON TABLE app.items TO editor;\n',
    },
    {
        name: 'a list with one item per line that fits on one line',
        sql: 'GRANT SELECT (\n    id,\n    name\n) ON TABLE app.items TO reader;\n',
        lines: [1],
        fixed: 'GRANT SELECT (id, name) ON TABLE app.items TO reader;\n',
    },
    {
        name: 'inserted columns that fit on one line',
        sql: "INSERT INTO app.items (\n    id, name\n) VALUES (1, 'one');\n",
        lines: [1],
        fixed: "INSERT INTO app.items (id, name) VALUES (1, 'one');\n",
    },
    {
        name: 'function parameters on a line past the print width',
        sql: 'CREATE FUNCTION app.price(p_id uuid, p_count integer) RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\n',
        lines: [1],
        fixed: 'CREATE FUNCTION app.price(\n    p_id uuid,\n    p_count integer\n) RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\n',
    },
    {
        name: 'parameters that end in a string default',
        sql: "CREATE FUNCTION app.label(p_id uuid, p_sort text DEFAULT 'recent') RETURNS text LANGUAGE sql AS $$ SELECT p_sort $$;\n",
        lines: [1],
        fixed: "CREATE FUNCTION app.label(\n    p_id uuid,\n    p_sort text DEFAULT 'recent'\n) RETURNS text LANGUAGE sql AS $$ SELECT p_sort $$;\n",
    },
    {
        name: 'parameters with an ARRAY default that holds a comma',
        sql: 'CREATE FUNCTION app.pick(p_ids integer[] DEFAULT ARRAY[1, 2], p_name text) RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\n',
        lines: [1],
        fixed: 'CREATE FUNCTION app.pick(\n    p_ids integer[] DEFAULT ARRAY[1, 2],\n    p_name text\n) RETURNS integer LANGUAGE sql AS $$ SELECT 1 $$;\n',
    },
    {
        name: 'argument types packed in a revoke past the print width',
        sql: 'REVOKE ALL ON FUNCTION app.due(\n    timestamptz, timestamptz\n) FROM public;\n',
        lines: [1],
        fixed: 'REVOKE ALL ON FUNCTION app.due(\n    timestamptz,\n    timestamptz\n) FROM public;\n',
    },
    {
        // The first list breaks, and the line after it fits.
        name: 'two column lists on a line past the print width',
        sql: 'GRANT INSERT (id, name), UPDATE (name, price) ON TABLE app.items TO editor;\n',
        lines: [1],
        fixed: 'GRANT INSERT (\n    id,\n    name\n), UPDATE (name, price) ON TABLE app.items TO editor;\n',
    },
] as const;
export const LIST_LAYOUT_PASSES = [
    { name: 'a short list on one line', sql: 'GRANT SELECT (id, name) ON TABLE app.items TO reader;\n' },
    {
        name: 'parameters one per line that end in string defaults',
        sql: "CREATE FUNCTION app.label(\n    p_sort text DEFAULT 'recent',\n    p_tags text[] DEFAULT '{}'\n) RETURNS text LANGUAGE sql AS $$ SELECT p_sort $$;\n",
    },
    {
        name: 'a list that holds a comment',
        sql: 'GRANT INSERT (\n    id, -- The key.\n    name, price\n) ON TABLE app.items TO editor;\n',
    },
    {
        name: 'a parameter with a type that holds a comma',
        sql: 'CREATE FUNCTION app.round(p numeric(10, 2)) RETURNS numeric LANGUAGE sql AS $$ SELECT p $$;\n',
    },
] as const;

// sections
export const CHECKED_TABLE_SQL = `${BANNER_LINE}
-- Check functions
${BANNER_LINE}

CREATE FUNCTION app.trimmed_length(p text) RETURNS integer LANGUAGE sql IMMUTABLE AS $$ SELECT length(trim(p)) $$;
CREATE FUNCTION app.is_short(p text) RETURNS boolean LANGUAGE sql IMMUTABLE AS $$ SELECT app.trimmed_length(p) < 10 $$;

${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (id uuid, name text CHECK (app.is_short(name)));
`;
export const ROLE_POLICIES_SQL = `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.alpha (id uuid);
CREATE TABLE app.beta (id uuid);

${BANNER_LINE}
-- Row Level Security
${BANNER_LINE}

ALTER TABLE app.alpha ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.beta ENABLE ROW LEVEL SECURITY;

CREATE POLICY editor_can_manage_alpha ON app.alpha FOR ALL TO editor USING (true);
CREATE POLICY editor_can_manage_beta ON app.beta FOR ALL TO editor USING (true);

CREATE POLICY reader_can_read_alpha ON app.alpha FOR SELECT TO reader USING (true);
CREATE POLICY reader_can_read_beta ON app.beta FOR SELECT TO reader USING (true);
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
export const LOWERCASE_HEADER_SQL = `${BANNER_LINE}
-- migration: 1_layout.sql
${BANNER_LINE}
-- purpose: Creates the schema of the app.
${BANNER_LINE}

${BANNER_LINE}
-- Schema
${BANNER_LINE}

CREATE SCHEMA app;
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
export const TITLE_CASE_SAMPLE = {
    sql: `${BANNER_LINE}\n-- internal Functions: Text\n${BANNER_LINE}\n\nCREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n`,
    message: 'Write this title as `Internal functions: Text`.',
} as const;
