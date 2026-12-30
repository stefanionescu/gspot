import { BANNER_LINE } from '#tests/config/setup/languages.ts';

// row security
const ROW_SECURITY_TABLES_SQL = `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.orders (id uuid);
CREATE TABLE app.items (id uuid);
CREATE TABLE app.shopper (id uuid);

${BANNER_LINE}
-- Row Level Security
${BANNER_LINE}

`;
export const COMMENTED_RUN_SAMPLE = {
    sql: `${ROW_SECURITY_TABLES_SQL}ALTER TABLE app.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.items ENABLE ROW LEVEL SECURITY; -- items
`,
    fixed: `${ROW_SECURITY_TABLES_SQL}ALTER TABLE app.items ENABLE ROW LEVEL SECURITY; -- items
ALTER TABLE app.orders ENABLE ROW LEVEL SECURITY;
`,
} as const;
export const ROW_SECURITY_RUN_SQL = `${ROW_SECURITY_TABLES_SQL}ALTER TABLE app.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.shopper ENABLE ROW LEVEL SECURITY;
`;
export const ROW_SECURITY_SORTED_SQL = `${ROW_SECURITY_TABLES_SQL}ALTER TABLE app.items ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.shopper ENABLE ROW LEVEL SECURITY;
`;
export const ROW_SECURITY_SUBTYPES_SQL = `${ROW_SECURITY_TABLES_SQL}ALTER TABLE app.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE app.items FORCE ROW LEVEL SECURITY;
`;

// section layout
export const SECTION_CASES = [
    {
        name: 'a banner line of another width',
        sql: `-- ${'='.repeat(70)}
-- Tables
-- ${'='.repeat(70)}

CREATE TABLE app.items (id uuid);
`,
        findings: [{ rule: 'section-banner', text: '-- Tables' }],
    },
    {
        name: 'a title that names no section',
        sql: `${BANNER_LINE}
-- API functions
${BANNER_LINE}

CREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;
`,
        findings: [{ rule: 'section-banner', text: '-- API functions' }],
    },
    {
        name: 'a banner of two title lines',
        sql: `${BANNER_LINE}
-- Tables
-- and more
${BANNER_LINE}

CREATE TABLE app.items (id uuid);
`,
        findings: [{ rule: 'section-banner', text: '-- Tables' }],
    },
    {
        name: 'Indexes above Internal functions',
        sql: `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (id uuid);

${BANNER_LINE}
-- Indexes
${BANNER_LINE}

CREATE INDEX items_id_index ON app.items (id);

${BANNER_LINE}
-- Internal functions
${BANNER_LINE}

CREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;
`,
        findings: [{ rule: 'section-order', text: '-- Internal functions' }],
    },
    {
        name: 'a topic away from the other topics of its section',
        sql: `${BANNER_LINE}
-- Internal functions: Text
${BANNER_LINE}

CREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;

${BANNER_LINE}
-- Trigger functions
${BANNER_LINE}

CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;

${BANNER_LINE}
-- Internal functions: Time
${BANNER_LINE}

CREATE FUNCTION app.two() RETURNS int LANGUAGE sql AS $$ SELECT 2 $$;
`,
        findings: [{ rule: 'section-order', text: '-- Internal functions: Time' }],
    },
    {
        name: 'a section without statements',
        sql: `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (id uuid);

${BANNER_LINE}
-- Views
${BANNER_LINE}

${BANNER_LINE}
-- Indexes
${BANNER_LINE}

CREATE INDEX items_id_index ON app.items (id);
`,
        findings: [{ rule: 'empty-section', text: '-- Views' }],
    },
    {
        name: 'an index under Tables',
        sql: `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (id uuid);
CREATE INDEX items_id_index ON app.items (id);
`,
        findings: [{ rule: 'misplaced-statement', text: 'CREATE INDEX' }],
    },
    {
        name: 'a trigger function under Internal functions',
        sql: `${BANNER_LINE}
-- Internal functions
${BANNER_LINE}

CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RETURN NEW; END $$;
`,
        findings: [{ rule: 'misplaced-statement', text: 'CREATE FUNCTION' }],
    },
    {
        name: 'a function under Trigger functions that returns no trigger',
        sql: `${BANNER_LINE}
-- Trigger functions
${BANNER_LINE}

CREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;
`,
        findings: [{ rule: 'misplaced-statement', text: 'CREATE FUNCTION' }],
    },
    {
        name: 'a row inserted under Tables',
        sql: `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.config (id int);
INSERT INTO app.config (id) VALUES (1);
`,
        findings: [{ rule: 'misplaced-statement', text: 'INSERT INTO' }],
    },
    {
        name: 'a cron job under Tables that names the database before the cron schema',
        sql: `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.config (id int);
SELECT postgres.cron.schedule('sweep', '0 * * * *', 'SELECT 1');
`,
        findings: [{ rule: 'misplaced-statement', text: 'postgres.cron.schedule' }],
    },
    {
        name: 'a statement above the first banner',
        sql: `CREATE SCHEMA app;

${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (id uuid);
`,
        findings: [{ rule: 'misplaced-statement', text: 'CREATE SCHEMA' }],
    },
    {
        name: 'a check function that no table calls',
        sql: `${BANNER_LINE}
-- Check functions
${BANNER_LINE}

CREATE FUNCTION app.is_short(p text) RETURNS boolean LANGUAGE sql AS $$ SELECT length(p) < 10 $$;

${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (id uuid, name text);
`,
        findings: [{ rule: 'check-function', text: 'CREATE FUNCTION' }],
    },
    {
        name: 'a change to a table that the migration creates',
        sql: `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (id uuid);
ALTER TABLE app.items ADD CONSTRAINT items_id_key UNIQUE (id);
`,
        findings: [{ rule: 'table-alteration', text: 'ADD CONSTRAINT' }],
    },
    {
        name: 'row level security turned on after a policy',
        sql: `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.items (id uuid);

${BANNER_LINE}
-- Row Level Security
${BANNER_LINE}

CREATE POLICY reader_can_read_items ON app.items FOR SELECT TO reader USING (true);
ALTER TABLE app.items ENABLE ROW LEVEL SECURITY;
`,
        findings: [{ rule: 'row-security-order', text: 'ENABLE ROW LEVEL SECURITY' }],
    },
    {
        name: 'policies out of the order of their tables',
        sql: `${BANNER_LINE}
-- Tables
${BANNER_LINE}

CREATE TABLE app.alpha (id uuid);
CREATE TABLE app.beta (id uuid);

${BANNER_LINE}
-- Row Level Security
${BANNER_LINE}

CREATE POLICY reader_can_read_beta ON app.beta FOR SELECT TO reader USING (true);
CREATE POLICY reader_can_read_alpha ON app.alpha FOR SELECT TO reader USING (true);
`,
        findings: [{ rule: 'row-security-order', text: 'reader_can_read_alpha' }],
    },
    {
        name: 'a line that turns on row level security shorter than the line above it',
        sql: ROW_SECURITY_RUN_SQL,
        findings: [{ rule: 'row-security-length', text: 'ALTER TABLE app.items' }],
    },
    {
        name: 'a migration without banners',
        sql: `SET lock_timeout = '10s';
CREATE SCHEMA app;
CREATE TABLE app.items (id uuid);
`,
        findings: [{ rule: 'misplaced-statement', text: 'CREATE SCHEMA' }],
    },
] as const;
export const TITLE_CASE_SAMPLE = {
    sql: `${BANNER_LINE}
-- internal Functions: Text
${BANNER_LINE}

CREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;
`,
    message: 'Write this title as `Internal functions: Text`.',
} as const;

// statement sections
export const FROZEN_FORMAT_SETTINGS = `[format]
print_width = 80

[postgres]
frozen_through = "1"
`;
export const STATEMENT_SECTIONS = (
    [
        ['Views', 'CREATE MATERIALIZED VIEW shop.summary AS SELECT 1 AS id;'],
        ['Tables', 'CREATE TABLE shop.snapshot AS SELECT 1 AS id;'],
        ['Tables', 'DROP TABLE shop.users;'],
        ['Views', 'DROP VIEW shop.summary;'],
        ['Tables', 'ALTER TABLE shop.users RENAME TO customers;'],
        ['Views', 'ALTER VIEW shop.summary RENAME TO totals;'],
        ['Tables', 'ALTER TABLE shop.users SET SCHEMA archive;'],
        ['Views', 'ALTER VIEW shop.summary SET SCHEMA archive;'],
        ['Rows', "UPDATE shop.users SET name = 'Adam';"],
        ['Buckets', "UPDATE storage.buckets SET name = 'avatars';"],
        ['Rows', 'DELETE FROM shop.users;'],
        ['Buckets', 'DELETE FROM storage.buckets;'],
        ['Roles', "ALTER ROLE reader SET search_path TO 'shop';"],
        ['Data API', "ALTER ROLE reader SET pgrst.db_schemas TO 'shop';"],
    ] as const
).map(([section, statement]) => ({
    statement,
    section,
    wrong: `${BANNER_LINE}
-- Grants
${BANNER_LINE}

${statement}
`,
    right: `${BANNER_LINE}
-- ${section}
${BANNER_LINE}

${statement}
`,
}));
