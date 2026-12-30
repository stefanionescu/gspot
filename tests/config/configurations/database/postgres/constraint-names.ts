// constraint suggestions
// A table name of 60 bytes leaves two bytes after `<table>_` in a name, so PostgreSQL cuts each name that the templates
// give it.
const LONG_TABLE = 'subscription_renewal_reminder_notification_preferences_queue';
// A table name of 61 bytes leaves one byte after `<table>_`, too few for a character of two bytes.
const LONGER_TABLE = `${LONG_TABLE}s`;
// PostgreSQL keeps 63 bytes of a name, so a name that starts with a table name of 63 bytes keeps only the table name.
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
        name: 'names on a table near 60 bytes that PostgreSQL cuts to 63 bytes',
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
        name: 'names on a table of 63 bytes that PostgreSQL cuts to the table name',
        files: {
            [ORDERS_PATH]: `CREATE TABLE app.${LONGEST_TABLE} (id uuid CONSTRAINT ${LONGEST_TABLE}_pkey PRIMARY KEY, email text CONSTRAINT ${LONGEST_TABLE}_email_key UNIQUE);\n`,
        },
        findings: [],
    },
    {
        name: 'a foreign key name that PostgreSQL cuts before a character of two bytes',
        files: {
            [ORDERS_PATH]: `ALTER TABLE app.orders ADD CONSTRAINT orders_${'x'.repeat(55)}éyyy_fkey FOREIGN KEY (customer_id) REFERENCES app.customers (id);\n`,
        },
        findings: [],
    },
    {
        name: 'a foreign key name that PostgreSQL cuts before a character of four bytes',
        files: {
            [ORDERS_PATH]: `ALTER TABLE app.orders ADD CONSTRAINT orders_${'x'.repeat(53)}😀yyy_fkey FOREIGN KEY (customer_id) REFERENCES app.customers (id);\n`,
        },
        findings: [],
    },
    {
        name: 'an index name in capitals that PostgreSQL folds and cuts before a character of two bytes',
        files: { [ORDERS_PATH]: `CREATE INDEX Orders_${'X'.repeat(55)}éYYY_Index ON app.orders (customer_id);\n` },
        findings: [],
    },
    {
        name: 'a quoted unique key name on a table of 61 bytes that PostgreSQL cuts inside its subject',
        files: {
            [ORDERS_PATH]: `CREATE TABLE app.${LONGER_TABLE} (email text CONSTRAINT "${LONGER_TABLE}_é_key" UNIQUE);\n`,
        },
        findings: [],
    },
    {
        name: 'a primary key name that PostgreSQL cuts after the whole name of a primary key',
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
        name: 'an index named with the suffix that PostgreSQL gives an unnamed index',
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

// renames
export const KEY_RENAMES = {
    files: {
        'migrations/1_create.sql': `CREATE TABLE app.orders (
    id int CONSTRAINT orders_pkey PRIMARY KEY,
    price int CONSTRAINT orders_price_check CHECK (price > 0)
);
CREATE INDEX orders_price_index ON app.orders(price) WHERE price > 10;
`,
        'migrations/2_rename.sql': `ALTER TABLE app.orders RENAME CONSTRAINT orders_price_check TO bad;
ALTER TABLE app.orders RENAME CONSTRAINT bad TO orders_amount_check;
ALTER INDEX app.orders_pkey RENAME TO wrong;
ALTER TABLE app.orders RENAME CONSTRAINT wrong TO orders_pkey;
ALTER INDEX app.orders_price_index RENAME TO amount;
ALTER INDEX app.amount RENAME TO orders_amount_index;
DROP INDEX app.orders_amount_index;
`,
    },
    findings: [
        { line: 1, rule: 'constraint-name' },
        { line: 3, rule: 'constraint-name' },
        { line: 5, rule: 'index-name' },
    ],
} as const;
