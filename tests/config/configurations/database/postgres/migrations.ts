// foreign key indexes
export const CASCADE_DROP_CASES = [
    {
        name: 'dropping a key with CASCADE drops the foreign keys that reference its columns',
        files: {
            'migrations/1_users.sql': `CREATE TABLE users (id int PRIMARY KEY, email text UNIQUE);
CREATE TABLE posts (author_id int REFERENCES users, author_email text REFERENCES users (email));
CREATE TABLE comments (user_id int REFERENCES users (id));
ALTER TABLE users DROP CONSTRAINT users_pkey CASCADE;
ALTER TABLE users ADD PRIMARY KEY (id);
ALTER TABLE posts ADD FOREIGN KEY (author_id) REFERENCES users;
ALTER TABLE users DROP CONSTRAINT users_email_key CASCADE;
`,
        },
        fingerprints: ['public.posts.posts_author_id_fkey'],
    },
    {
        name: 'dropping a table with CASCADE drops the foreign keys that reference it',
        files: {
            'migrations/1_users.sql': `CREATE TABLE users (id int PRIMARY KEY);
CREATE TABLE posts (author_id int REFERENCES users (id));
DROP TABLE users CASCADE;
CREATE TABLE users (id int PRIMARY KEY);
ALTER TABLE posts ADD FOREIGN KEY (author_id) REFERENCES users (id);
`,
        },
        fingerprints: ['public.posts.posts_author_id_fkey'],
    },
    {
        name: 'a foreign key follows the renamed table and columns that it references, so CASCADE still drops it',
        files: {
            'migrations/1_users.sql': `CREATE TABLE users (id int UNIQUE);
CREATE TABLE posts (author_id int REFERENCES users (id));
CREATE TABLE teams (id int PRIMARY KEY);
CREATE TABLE members (team_id int REFERENCES teams);
ALTER TABLE users RENAME COLUMN id TO user_id;
ALTER TABLE users RENAME TO accounts;
ALTER TABLE teams SET SCHEMA app;
ALTER TABLE accounts DROP CONSTRAINT users_id_key CASCADE;
DROP TABLE app.teams CASCADE;
`,
        },
        fingerprints: [],
    },
] as const;
export const COMPOSITE_INDEX_CASES = [
    { index: 'CREATE INDEX orders_lookup ON orders (tenant_id, user_id);', expected: [] },
    { index: 'CREATE INDEX orders_lookup ON orders (user_id, tenant_id, id);', expected: [] },
    { index: 'CREATE INDEX orders_lookup ON orders (id, tenant_id, user_id);', expected: ['foreign-key-index'] },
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
            fingerprint: 'orders.orders.orders_currency_code_fkey',
            message:
                'orders.orders.orders_currency_code_fkey (currency_code) is a foreign key, but no index starts with these columns and no primary or unique key uses only these columns.',
        },
        {
            line: 1,
            fingerprint: 'orders.orders.orders_customer_fk',
            message:
                'orders.orders.orders_customer_fk (customer_id) is a foreign key, but no index starts with these columns and no primary or unique key uses only these columns.',
        },
    ],
} as const;
export const RENAMED_ORDER_KEYS = {
    sql: 'ALTER TABLE orders.orders RENAME CONSTRAINT orders_customer_fk TO orders_buyer_fk;\nALTER TABLE orders.orders RENAME TO purchases;\n',
    fingerprints: ['orders.purchases.orders_currency_code_fkey', 'orders.purchases.orders_buyer_fk'],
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
