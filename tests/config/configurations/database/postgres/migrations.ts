// edited migrations
export const CHILD_SCOPE_MIGRATION_PATH = 'app/supabase/migrations/20240201_teams.sql';
export const CHILD_SCOPE_MIGRATIONS = {
    'supabase/migrations/20240201_teams.sql': 'SELECT 1;\n',
    [CHILD_SCOPE_MIGRATION_PATH]: 'SELECT 1;\n',
    'app/supabase/migrations/20240301_members.sql': 'SELECT 1;\n',
} as const;
export const DRIFT_GUARD_ORDER_SAMPLE = {
    files: {
        'migrations/1_guards.sql':
            'CREATE OR REPLACE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\nCREATE TABLE IF NOT EXISTS teams (id int);\n',
    },
    findings: [
        {
            line: 1,
            message:
                '`OR REPLACE` hides schema drift on a function that no earlier migration creates. Remove it, so that the migration fails when the function already exists.',
        },
        {
            line: 2,
            message:
                '`IF NOT EXISTS` hides schema drift. Use it only on `CREATE INDEX CONCURRENTLY`, which cannot run in a transaction.',
        },
    ],
} as const;
export const NAME_COLUMN_SQL = 'ALTER TABLE teams ADD COLUMN name text;\n';
export const REPLACEMENT_DRIFT_CASES = [
    {
        name: 'CREATE OR REPLACE that repeats the text of an earlier migration',
        tables: '',
        files: {
            'migrations/1_create.sql':
                'CREATE OR REPLACE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n',
            'migrations/2_change.sql':
                'CREATE OR REPLACE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 2 $$;\n',
            'migrations/3_revert.sql':
                'CREATE OR REPLACE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n',
        },
        findings: [{ file: 'migrations/1_create.sql', line: 1 }],
    },
    {
        name: 'CREATE OR REPLACE whose argument type names another schema than the CREATE',
        tables: '',
        files: {
            'migrations/1_create.sql':
                'CREATE FUNCTION app.one(p status) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n',
            'migrations/2_replace.sql': `CREATE OR REPLACE FUNCTION app.one(p public.status) RETURNS int LANGUAGE sql AS $$ SELECT 2 $$;
CREATE OR REPLACE FUNCTION app.one(p app.status) RETURNS int LANGUAGE sql AS $$ SELECT 3 $$;
`,
        },
        findings: [{ file: 'migrations/2_replace.sql', line: 2 }],
    },
    {
        name: 'CREATE OR REPLACE of a new overload, of a new procedure, and of a function that an earlier migration creates',
        tables: '',
        files: {
            'migrations/1_create.sql': 'CREATE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n',
            'migrations/2_replace.sql': `CREATE OR REPLACE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 2 $$;
CREATE OR REPLACE FUNCTION app.one(p_id int) RETURNS int LANGUAGE sql AS $$ SELECT p_id $$;
CREATE OR REPLACE PROCEDURE app.sweep() LANGUAGE sql AS $$ SELECT 1 $$;
`,
        },
        findings: [
            { file: 'migrations/2_replace.sql', line: 2 },
            { file: 'migrations/2_replace.sql', line: 3 },
        ],
    },
    {
        name: 'CREATE OR REPLACE of a function that only an earlier ALTER FUNCTION names',
        tables: '',
        files: {
            'migrations/1_alter.sql': "ALTER FUNCTION app.one() SET search_path = '';\n",
            'migrations/2_replace.sql':
                'CREATE OR REPLACE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n',
        },
        findings: [{ file: 'migrations/2_replace.sql', line: 1 }],
    },
    {
        name: 'CREATE OR REPLACE of a new function in a migration with CRLF line ends',
        tables: '',
        files: {
            'migrations/1_replace.sql':
                "SET lock_timeout = '1s';\r\nCREATE OR REPLACE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\r\n",
        },
        findings: [{ file: 'migrations/1_replace.sql', line: 2 }],
    },
    {
        name: 'CREATE OR REPLACE of a new function in a frozen migration, and of that function in a later one',
        tables: '[postgres]\nfrozen_through = "1"\n',
        files: {
            'migrations/1_replace.sql':
                'CREATE OR REPLACE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n',
            'migrations/2_replace.sql':
                'CREATE OR REPLACE FUNCTION app.one() RETURNS int LANGUAGE sql AS $$ SELECT 2 $$;\n',
        },
        findings: [],
    },
    {
        name: 'CREATE OR REPLACE of a function whose argument type an earlier CREATE writes without public',
        tables: '',
        files: {
            'migrations/1_create.sql':
                'CREATE FUNCTION app.one(p_status app_status) RETURNS int LANGUAGE sql AS $$ SELECT 1 $$;\n',
            'migrations/2_replace.sql':
                'CREATE OR REPLACE FUNCTION app.one(p_status public.app_status) RETURNS int LANGUAGE sql AS $$ SELECT 2 $$;\n',
        },
        findings: [],
    },
    {
        name: 'CREATE OR REPLACE with integer of a function that an earlier CREATE declares with int',
        tables: '',
        files: {
            'migrations/1_create.sql':
                'CREATE FUNCTION app.one(p_id int) RETURNS int LANGUAGE sql AS $$ SELECT p_id $$;\n',
            'migrations/2_replace.sql':
                'CREATE OR REPLACE FUNCTION app.one(p_id integer) RETURNS int LANGUAGE sql AS $$ SELECT p_id $$;\n',
        },
        findings: [],
    },
] as const;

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
export const ORDER_KEYS = {
    sql: 'CREATE TABLE orders.orders (id bigint PRIMARY KEY, currency_code text REFERENCES orders.currencies (code), customer_id bigint, CONSTRAINT orders_customer_fk FOREIGN KEY (customer_id) REFERENCES orders.customers (id));\n',
    findings: [
        {
            line: 1,
            fingerprint: 'orders.orders(currency_code)',
            message:
                'orders.orders(currency_code) has no qualifying full index. Start the index with all foreign key columns or use a unique key made only of those columns.',
        },
        {
            line: 1,
            fingerprint: 'orders.orders(customer_id)',
            message:
                'orders.orders(customer_id) has no qualifying full index. Start the index with all foreign key columns or use a unique key made only of those columns.',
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
export const MIGRATION_FOLDERS = {
    'supabase/migrations/1_first.sql': 'CREATE TABLE first_table(id int);',
    'db/migrations/2_second.sql': 'CREATE TABLE second_table(id int);',
    'migrations/3_third.sql': 'CREATE TABLE third_table(id int);',
    'migrations/4_rollback.down.sql': 'invalid SQL;',
    'custom/5_custom.sql': 'CREATE TABLE custom_table(id int);',
    'custom_extra/6_ignored.sql': 'invalid SQL;',
} as const;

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
