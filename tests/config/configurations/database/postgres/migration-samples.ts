// banners
export const BANNER_LINE = `-- ${'='.repeat(76)}`;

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
// A call may name the database before the schema.
export const DATABASE_CALL_SQL = CHECKED_TABLE_SQL.replace('CHECK (app.', 'CHECK (postgres.app.');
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
