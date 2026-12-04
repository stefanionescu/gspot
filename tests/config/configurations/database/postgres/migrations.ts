// edited migrations
export const CHILD_SCOPE_MIGRATION_PATH = 'app/supabase/migrations/20240201_teams.sql';
export const CHILD_SCOPE_MIGRATIONS = {
    'supabase/migrations/20240201_teams.sql': 'SELECT 1;\n',
    [CHILD_SCOPE_MIGRATION_PATH]: 'SELECT 1;\n',
    'app/supabase/migrations/20240301_members.sql': 'SELECT 1;\n',
} as const;

// foreign key indexes
export const TABLE_DROP_CASES = [
    {
        name: 'dropping a table drops the foreign keys that reference it',
        files: {
            'migrations/1_users.sql': `CREATE TABLE users (id int PRIMARY KEY);
CREATE TABLE posts (author_id int REFERENCES users (id));
DROP TABLE users;
`,
        },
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
    },
] as const;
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
    { index: 'CREATE UNIQUE INDEX orders_lookup ON orders ((user_id + 0));', expected: ['foreign-key-index'] },
    { index: 'CREATE INDEX orders_lookup ON orders (tenant_id, user_id) WHERE user_id IS NOT NULL;', expected: [] },
    {
        index: 'CREATE INDEX orders_lookup ON orders (tenant_id, user_id) WHERE id IS NOT NULL;',
        expected: ['foreign-key-index'],
    },
    {
        index: 'CREATE INDEX orders_lookup ON orders (tenant_id, user_id) WHERE user_id IS NULL;',
        expected: ['foreign-key-index'],
    },
    {
        index: 'CREATE INDEX orders_lookup ON orders (tenant_id, user_id) WHERE user_id IS NOT NULL OR id > 0;',
        expected: ['foreign-key-index'],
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
