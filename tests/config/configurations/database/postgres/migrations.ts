// constraint names
// A table name of 60 bytes leaves two bytes after `<table>_` in a name, so Postgres cuts each name that the templates
// give it.
const LONG_TABLE = 'subscription_renewal_reminder_notification_preferences_queue';
// A table name of 61 bytes leaves one byte after `<table>_`, too few for a character of two bytes.
const LONGER_TABLE = `${LONG_TABLE}s`;
// Postgres keeps 63 bytes of a name, so a name that starts with a table name of 63 bytes keeps only the table name.
const LONGEST_TABLE = `${LONG_TABLE}_v2`;
const ORDERS_PATH = 'migrations/1_orders.sql';
export const ORDERS_WITHOUT_NAMES = {
    files: {
        [ORDERS_PATH]: `CREATE TABLE app.orders (
    id uuid PRIMARY KEY,
    during tstzrange,
    EXCLUDE USING gist (during WITH &&)
);

CREATE INDEX ON app.orders (during);
`.replaceAll('\n', '\r\n'),
    },
    findings: [
        { line: 2, column: 13, rule: 'constraint-name' },
        { line: 4, column: 5, rule: 'constraint-name' },
        { line: 7, column: 1, rule: 'index-name' },
    ],
} as const;
export const CONSTRAINT_NAME_CASES = [
    {
        name: 'constraints and indexes whose names fit the template of their kind',
        files: {
            [ORDERS_PATH]: `CREATE TABLE app.orders (
    id uuid CONSTRAINT orders_pkey PRIMARY KEY,
    email text,
    during tstzrange,
    total integer NOT NULL DEFAULT 0,
    customer_id uuid,
    CONSTRAINT orders_email_key UNIQUE (email),
    CONSTRAINT orders_during_excl EXCLUDE USING gist (during WITH &&),
    CONSTRAINT orders_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES app.customers (id),
    CONSTRAINT orders_total_check CHECK (total >= 0)
);
CREATE INDEX orders_customer_id_index ON app.orders (customer_id);
CREATE UNIQUE INDEX orders_lower_email_key ON app.orders (lower(email));
`,
        },
        findings: [],
    },
    {
        name: 'keys that USING INDEX adds with the name of their index',
        files: {
            [ORDERS_PATH]: `ALTER TABLE app.orders ADD PRIMARY KEY USING INDEX orders_pkey;
ALTER TABLE app.orders ADD UNIQUE USING INDEX orders_email_key;
ALTER TABLE app.orders ADD CONSTRAINT orders_phone_key UNIQUE USING INDEX orders_phone_index;
`,
        },
        findings: [],
    },
    {
        name: 'a key that USING INDEX adds from an index named for another kind',
        files: { [ORDERS_PATH]: 'ALTER TABLE app.orders ADD UNIQUE USING INDEX orders_email_index;\n' },
        findings: [{ line: 1, column: 28, rule: 'constraint-name' }],
    },
    {
        name: 'the constraints of a column that ADD COLUMN adds',
        files: {
            [ORDERS_PATH]:
                'ALTER TABLE app.orders ADD COLUMN total integer CONSTRAINT orders_total_check CHECK (total >= 0);\nALTER TABLE app.orders ADD COLUMN tax integer CHECK (tax >= 0);\n',
        },
        findings: [{ line: 2, column: 47, rule: 'constraint-name' }],
    },
    {
        name: 'unnamed checks in two columns of one table, after a character of three bytes',
        files: {
            [ORDERS_PATH]: `CREATE TABLE app.orders (
    total integer CHECK (total >= 0),
    -- The tax in €.
    tax integer CHECK (tax >= 0)
);
`,
        },
        findings: [
            { line: 2, column: 19, rule: 'constraint-name' },
            { line: 4, column: 17, rule: 'constraint-name' },
        ],
    },
    {
        name: 'names on a table near 60 bytes that Postgres cuts to 63 bytes',
        files: {
            [ORDERS_PATH]: `CREATE TABLE app.${LONG_TABLE} (
    id uuid CONSTRAINT ${LONG_TABLE}_pkey PRIMARY KEY,
    customer_id uuid CONSTRAINT ${LONG_TABLE}_customer_id_fkey REFERENCES app.customers (id)
);
CREATE INDEX ${LONG_TABLE}_customer_id_index ON app.${LONG_TABLE} (customer_id);
`,
        },
        findings: [],
    },
    {
        name: 'names on a table near 60 bytes that leave their template after the cut',
        files: {
            [ORDERS_PATH]: `CREATE TABLE app.${LONG_TABLE} (id uuid CONSTRAINT ${LONG_TABLE}_primary PRIMARY KEY);\nCREATE INDEX lookup_${LONG_TABLE} ON app.${LONG_TABLE} (id);\n`,
        },
        findings: [
            { line: 1, column: 88, rule: 'constraint-name' },
            { line: 2, column: 1, rule: 'index-name' },
        ],
    },
    {
        name: 'names on a table of 63 bytes that Postgres cuts to the table name',
        files: {
            [ORDERS_PATH]: `CREATE TABLE app.${LONGEST_TABLE} (id uuid CONSTRAINT ${LONGEST_TABLE}_pkey PRIMARY KEY, email text CONSTRAINT ${LONGEST_TABLE}_email_key UNIQUE);\n`,
        },
        findings: [],
    },
    {
        name: 'a foreign key name that Postgres cuts before a character of two bytes',
        files: {
            [ORDERS_PATH]: `ALTER TABLE app.orders ADD CONSTRAINT orders_${'x'.repeat(55)}éyyy_fkey FOREIGN KEY (customer_id) REFERENCES app.customers (id);\n`,
        },
        findings: [],
    },
    {
        name: 'a foreign key name that Postgres cuts before a character of four bytes',
        files: {
            [ORDERS_PATH]: `ALTER TABLE app.orders ADD CONSTRAINT orders_${'x'.repeat(53)}😀yyy_fkey FOREIGN KEY (customer_id) REFERENCES app.customers (id);\n`,
        },
        findings: [],
    },
    {
        name: 'an index name in capitals that Postgres folds and cuts before a character of two bytes',
        files: { [ORDERS_PATH]: `CREATE INDEX Orders_${'X'.repeat(55)}éYYY_Index ON app.orders (customer_id);\n` },
        findings: [],
    },
    {
        name: 'a quoted unique key name on a table of 61 bytes that Postgres cuts inside its subject',
        files: {
            [ORDERS_PATH]: `CREATE TABLE app.${LONGER_TABLE} (email text CONSTRAINT "${LONGER_TABLE}_é_key" UNIQUE);\n`,
        },
        findings: [],
    },
    {
        name: 'a primary key name that Postgres cuts after the whole name of a primary key',
        files: {
            [ORDERS_PATH]: `CREATE TABLE app.orders (id uuid CONSTRAINT orders_pkey_${'x'.repeat(60)} PRIMARY KEY);\n`,
        },
        findings: [{ line: 1, column: 34, rule: 'constraint-name' }],
    },
    {
        name: 'a written name of 63 bytes without the suffix of its kind',
        files: {
            [ORDERS_PATH]: `ALTER TABLE app.orders ADD CONSTRAINT orders_${'x'.repeat(56)} FOREIGN KEY (customer_id) REFERENCES app.customers (id);\n`,
        },
        findings: [{ line: 1, column: 28, rule: 'constraint-name' }],
    },
    {
        name: 'a written name of 62 bytes without the suffix of its kind',
        files: {
            [ORDERS_PATH]: `ALTER TABLE app.orders ADD CONSTRAINT orders_${'x'.repeat(55)} FOREIGN KEY (customer_id) REFERENCES app.customers (id);\n`,
        },
        findings: [{ line: 1, column: 28, rule: 'constraint-name' }],
    },
    {
        name: 'a primary key named with a subject',
        files: {
            [ORDERS_PATH]: 'CREATE TABLE app.orders (id uuid, CONSTRAINT orders_id_pkey PRIMARY KEY (id));\n',
        },
        findings: [{ line: 1, column: 35, rule: 'constraint-name' }],
    },
    {
        name: 'a primary key named with text after its suffix',
        files: { [ORDERS_PATH]: 'ALTER TABLE app.orders ADD CONSTRAINT orders_pkey_main PRIMARY KEY (id);\n' },
        findings: [{ line: 1, column: 28, rule: 'constraint-name' }],
    },
    {
        name: 'a foreign key named without a subject',
        files: {
            [ORDERS_PATH]:
                'ALTER TABLE app.orders ADD CONSTRAINT orders_fkey FOREIGN KEY (customer_id) REFERENCES app.customers (id);\n',
        },
        findings: [{ line: 1, column: 28, rule: 'constraint-name' }],
    },
    {
        name: 'a unique key named for another table',
        files: { [ORDERS_PATH]: 'ALTER TABLE app.orders ADD CONSTRAINT customers_email_key UNIQUE (email);\n' },
        findings: [{ line: 1, column: 28, rule: 'constraint-name' }],
    },
    {
        name: 'a check named without the suffix of its kind',
        files: {
            [ORDERS_PATH]: 'ALTER TABLE app.orders ADD CONSTRAINT orders_total_positive CHECK (total > 0);\n',
        },
        findings: [{ line: 1, column: 28, rule: 'constraint-name' }],
    },
    {
        name: 'a check named with the suffix of a unique key',
        files: { [ORDERS_PATH]: 'ALTER TABLE app.orders ADD CONSTRAINT orders_total_key CHECK (total > 0);\n' },
        findings: [{ line: 1, column: 28, rule: 'constraint-name' }],
    },
    {
        name: 'a unique index named with the suffix of an index that allows duplicates',
        files: { [ORDERS_PATH]: 'CREATE UNIQUE INDEX orders_email_index ON app.orders (email);\n' },
        findings: [{ line: 1, column: 1, rule: 'index-name' }],
    },
    {
        name: 'an index that allows duplicates named with the suffix of a unique one',
        files: { [ORDERS_PATH]: 'CREATE INDEX orders_email_key ON app.orders (email);\n' },
        findings: [{ line: 1, column: 1, rule: 'index-name' }],
    },
    {
        name: 'an index named with the suffix that Postgres gives an unnamed index',
        files: { [ORDERS_PATH]: 'CREATE INDEX orders_customer_id_idx ON app.orders (customer_id);\n' },
        findings: [{ line: 1, column: 1, rule: 'index-name' }],
    },
    { name: 'unnamed constraints and an unnamed index in CRLF text', ...ORDERS_WITHOUT_NAMES },
] as const;
export const SUGGESTED_NAME_SAMPLE = {
    files: {
        [ORDERS_PATH]: `ALTER TABLE app.orders ADD CONSTRAINT orders_fkey FOREIGN KEY (customer_id) REFERENCES app.customers (id);
CREATE TABLE app.customers (id uuid PRIMARY KEY);
CREATE INDEX ON app.orders (customer_id);
`,
    },
    messages: [
        'Rename the constraint orders_fkey to orders_<subject>_fkey.',
        'Name this constraint customers_pkey.',
        'Name this index orders_<subject>_index.',
    ],
} as const;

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
