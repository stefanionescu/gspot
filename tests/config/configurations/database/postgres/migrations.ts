// edited migrations
export const CHILD_SCOPE_MIGRATION_PATH = 'app/supabase/migrations/20240201_teams.sql';
export const CHILD_SCOPE_MIGRATIONS = {
    'supabase/migrations/20240201_teams.sql': 'SELECT 1;\n',
    [CHILD_SCOPE_MIGRATION_PATH]: 'SELECT 1;\n',
    'app/supabase/migrations/20240301_members.sql': 'SELECT 1;\n',
} as const;

// foreign key indexes
export const COMPOSITE_INDEX_CASES = [
    { index: 'CREATE INDEX orders_lookup ON orders (tenant_id, user_id);', expected: [] },
    { index: 'CREATE INDEX orders_lookup ON orders (user_id, tenant_id, id);', expected: [] },
    { index: 'CREATE INDEX orders_lookup ON orders (id, tenant_id, user_id);', expected: ['foreign-key-index'] },
    {
        index: 'CREATE INDEX orders_lookup ON orders (id) INCLUDE (tenant_id, user_id);',
        expected: ['foreign-key-index'],
    },
    { index: 'CREATE UNIQUE INDEX orders_lookup ON orders (user_id);', expected: [] },
    { index: 'ALTER TABLE orders ADD PRIMARY KEY (user_id);', expected: [] },
    { index: 'CREATE INDEX orders_lookup ON orders (user_id);', expected: ['foreign-key-index'] },
    { index: 'CREATE UNIQUE INDEX orders_lookup ON orders (user_id, id);', expected: ['foreign-key-index'] },
    {
        index: 'CREATE UNIQUE INDEX orders_lookup ON orders (user_id) WHERE user_id > 0;',
        expected: ['foreign-key-index'],
    },
    { index: 'CREATE UNIQUE INDEX orders_lookup ON orders ((user_id));', expected: [] },
    { index: 'CREATE UNIQUE INDEX orders_lookup ON orders ((user_id + 0));', expected: ['foreign-key-index'] },
    {
        index: 'CREATE INDEX orders_lookup ON orders (tenant_id, user_id) WHERE user_id IS NOT NULL;',
        expected: ['foreign-key-index'],
    },
] as const;
export const DROP_CASES = [
    {
        name: 'dropping a table drops the foreign keys that reference it',
        files: {
            'migrations/1_users.sql': `CREATE TABLE users (id int PRIMARY KEY);
CREATE TABLE posts (author_id int REFERENCES users (id));
DROP TABLE users;
`,
        },
        fingerprints: [],
    },
    {
        name: 'a foreign key follows the renamed table that it references, so dropping that table drops it',
        files: {
            'migrations/1_teams.sql': `CREATE TABLE teams (id int PRIMARY KEY);
CREATE TABLE members (team_id int REFERENCES teams);
ALTER TABLE teams RENAME TO squads;
ALTER TABLE squads SET SCHEMA app;
DROP TABLE app.squads;
`,
        },
        fingerprints: [],
    },
    {
        name: 'dropping a schema drops the foreign keys that reference its tables',
        files: {
            'migrations/1_parents.sql': `CREATE TABLE app.parents (id int PRIMARY KEY);
CREATE TABLE children (parent_id int REFERENCES app.parents (id));
DROP SCHEMA app CASCADE;
`,
        },
        fingerprints: [],
    },
    {
        name: 'DROP INDEX finds an unnamed index by the name that Postgres gives it',
        files: {
            'migrations/1_members.sql': `CREATE TABLE members (team_id int REFERENCES teams (id));
CREATE INDEX ON members (team_id);
DROP INDEX members_team_id_idx;
`,
        },
        fingerprints: ['public.members(team_id)'],
    },
    {
        name: 'DROP INDEX finds an unnamed index on expressions by the name that Postgres gives it',
        files: {
            'migrations/1_members.sql': `CREATE TABLE members (team_id int REFERENCES teams (id), name text);
CREATE INDEX ON members (team_id, lower(name), (team_id + 1));
DROP INDEX members_team_id_lower_expr_idx;
`,
        },
        fingerprints: ['public.members(team_id)'],
    },
    {
        name: 'DROP INDEX finds an unnamed index on a cast, a keyword, or a call by the name that Postgres gives it',
        files: {
            'migrations/1_accounts.sql': `CREATE TABLE events (account_id int REFERENCES accounts (id), created_at timestamptz);
CREATE INDEX ON events (account_id, (created_at::date));
DROP INDEX events_account_id_created_at_idx;
CREATE TABLE notes (account_id int REFERENCES accounts (id), kind text);
CREATE INDEX ON notes (account_id, coalesce(kind, ''));
DROP INDEX notes_account_id_coalesce_idx;
CREATE TABLE tags (account_id int REFERENCES accounts (id), name text);
CREATE INDEX ON tags (account_id, lower(name));
DROP INDEX tags_account_id_lower_idx;
`,
        },
        fingerprints: ['public.events(account_id)', 'public.notes(account_id)', 'public.tags(account_id)'],
    },
    {
        name: 'DROP INDEX finds an unnamed index on a wrapped expression by the name that Postgres gives it',
        files: {
            'migrations/1_items.sql': `CREATE TABLE items (account_id int REFERENCES accounts (id), data jsonb, name text, done boolean);
CREATE INDEX ON items (account_id, ((data->>'k')::int));
DROP INDEX items_account_id_int4_idx;
CREATE INDEX ON items (account_id, ((data->>'k')::text::int));
DROP INDEX items_account_id_int4_idx;
CREATE INDEX ON items (account_id, ((name)));
DROP INDEX items_account_id_name_idx;
CREATE INDEX ON items (account_id, (name COLLATE "C"));
DROP INDEX items_account_id_name_idx;
CREATE INDEX ON items (account_id, (CASE WHEN done THEN name END));
DROP INDEX items_account_id_case_idx;
CREATE INDEX ON items (account_id, (CASE WHEN done THEN 1 ELSE length(name) END));
DROP INDEX items_account_id_length_idx;
CREATE INDEX ON items (account_id, nullif(name, ''), greatest(account_id, 0));
DROP INDEX items_account_id_nullif_greatest_idx;
`,
        },
        fingerprints: ['public.items(account_id)'],
    },
    {
        name: 'USING INDEX adopts an unnamed index by the name that Postgres gives it',
        files: {
            'migrations/1_members.sql': `CREATE TABLE members (team_id int REFERENCES teams (id));
CREATE UNIQUE INDEX ON members (team_id);
ALTER TABLE members ADD CONSTRAINT members_team_key UNIQUE USING INDEX members_team_id_idx;
ALTER TABLE members DROP CONSTRAINT members_team_key;
`,
        },
        fingerprints: ['public.members(team_id)'],
    },
] as const;
export const ORDER_KEYS = {
    sql: 'CREATE TABLE orders.orders (id bigint PRIMARY KEY, currency_code text REFERENCES orders.currencies (code), customer_id bigint, CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES orders.customers (id));\n',
    findings: [
        {
            line: 1,
            fingerprint: 'orders.orders(currency_code)',
            message:
                'orders.orders(currency_code) is a foreign key, but no index starts with these columns and no primary or unique key uses only these columns.',
        },
        {
            line: 1,
            fingerprint: 'orders.orders(customer_id)',
            message:
                'orders.orders(customer_id) is a foreign key, but no index starts with these columns and no primary or unique key uses only these columns.',
        },
    ],
} as const;
export const RENAMED_ORDER_KEYS = {
    sql: 'ALTER TABLE orders.orders RENAME CONSTRAINT orders_customer_fk TO orders_buyer_fk;\nALTER TABLE orders.orders RENAME TO purchases;\n',
    fingerprints: ['orders.purchases(currency_code)', 'orders.purchases(customer_id)'],
} as const;

// migrations
export const FROZEN_MIGRATION_PATHS = ['db/V20240101__init.sql', 'db/V20240202__users.sql'] as const;
export const FROZEN_MIGRATION_CASES = [
    { through: '20240101', frozen: [FROZEN_MIGRATION_PATHS[0]] },
    { through: 'V20240101', frozen: [FROZEN_MIGRATION_PATHS[0]] },
    { through: 'none', frozen: [] },
    { through: 'all', frozen: FROZEN_MIGRATION_PATHS },
] as const;

// postgres generator
export const CHILD_MIGRATIONS = {
    'migrations/V1_root.sql': 'SELECT 1;\n',
    'app/migrations/V2_first.sql': 'SELECT 2;\n',
    'app/migrations/V10_next.sql': 'SELECT 10;\n',
    'other/migrations/V1_other.sql': 'SELECT 1;\n',
} as const;
export const CHILD_POSTGRES_SCOPE_TABLES = `[[scope]]
path = "app"

configurations = ["postgres"]
[scope.postgres]
frozen_through = "2"
`;
export const SQUAWK_MIGRATION_FILES = {
    'migrations/2_initial.sql': 'SELECT 1;\n',
    'migrations/10_next.sql': 'SELECT 1;\n',
    'migrations/9007199254740992_large.sql': 'SELECT 1;\n',
    'migrations/9007199254740993_later.sql': 'SELECT 1;\n',
    'migrations/V2_initial.sql': 'SELECT 1;\n',
} as const;
