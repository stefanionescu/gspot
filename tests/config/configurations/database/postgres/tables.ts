export const TABLE_FINDING_CASES = [
    {
        name: 'a table constraint above a column',
        sql: `CREATE TABLE app.items (
    CONSTRAINT items_pkey PRIMARY KEY (id),
    id bigint NOT NULL
);
`,
        findings: [{ rule: 'table-layout', line: 2 }],
    },
    {
        name: 'updated_at above created_at and another column',
        sql: `CREATE TABLE app.items (
    id bigint NOT NULL,
    updated_at timestamptz NOT NULL,
    created_at timestamptz NOT NULL,
    name text NOT NULL
);
`,
        findings: [
            { rule: 'table-layout', line: 3 },
            { rule: 'table-layout', line: 4 },
        ],
    },
    {
        // The REFERENCES states both actions, so foreign-key-actions passes it.
        name: 'a key, a reference, and a check inside column definitions',
        sql: `CREATE TABLE app.items (
    id bigint PRIMARY KEY,
    code text NOT NULL UNIQUE,
    owner_id bigint NOT NULL REFERENCES app.owners (id) ON UPDATE CASCADE ON DELETE CASCADE,
    price numeric CONSTRAINT items_price_check CHECK (price > 0)
);
`,
        findings: [
            { rule: 'table-layout', line: 2 },
            { rule: 'table-layout', line: 3 },
            { rule: 'table-layout', line: 4 },
            { rule: 'table-layout', line: 5 },
        ],
    },
    {
        name: 'table constraints out of order',
        sql: `CREATE TABLE app.items (
    id bigint NOT NULL,
    code text NOT NULL,
    owner_id bigint NOT NULL,
    note text,
    CONSTRAINT items_pkey PRIMARY KEY (id),
    CONSTRAINT items_owner_id_fkey FOREIGN KEY (owner_id)
    REFERENCES app.owners (id) ON UPDATE CASCADE ON DELETE CASCADE,
    EXCLUDE USING gist (note WITH =),
    CONSTRAINT items_note_check CHECK (note <> ''),
    CONSTRAINT items_code_key UNIQUE (code)
);
`,
        findings: [
            { rule: 'table-layout', line: 9 },
            { rule: 'table-layout', line: 11 },
        ],
    },
    {
        // PostgreSQL stores NO ACTION for an action left out, so only the text tells it apart from a written NO ACTION.
        name: 'foreign keys that leave out an action',
        sql: `CREATE TABLE app.orders (
    item_id bigint NOT NULL,
    CONSTRAINT orders_item_id_fkey FOREIGN KEY (item_id)
    REFERENCES app.items (id) ON DELETE NO ACTION
);
ALTER TABLE app.orders ADD CONSTRAINT orders_owner_id_fkey FOREIGN KEY (owner_id) REFERENCES app.owners (id), ADD CONSTRAINT orders_shop_id_fkey FOREIGN KEY (shop_id) REFERENCES app.shops (id) ON UPDATE CASCADE ON DELETE SET NULL;
`,
        findings: [
            { rule: 'foreign-key-actions', line: 4 },
            { rule: 'foreign-key-actions', line: 6 },
        ],
    },
    {
        // The finding starts at the constraint, not at the comment that ends the line above it.
        name: 'a table constraint above a column, below a comment at the end of a line',
        sql: `CREATE TABLE app.items (
    code text NOT NULL, -- The code.
    CONSTRAINT items_code_key UNIQUE (code),
    id bigint NOT NULL
);
`,
        findings: [{ rule: 'table-layout', line: 3 }],
    },
    {
        name: 'created_at below a comment line, above another column',
        sql: `CREATE TABLE app.items (
    id bigint NOT NULL,
    -- When the row was made.
    created_at timestamptz NOT NULL,
    name text NOT NULL
);
`,
        findings: [{ rule: 'table-layout', line: 4 }],
    },
    {
        // The parser blanks the psql line, so the locations of the parse tree count fewer bytes than the file holds. Bun
        // writes each letter outside ASCII in String.raw as its escape, so the letters stand in a substitution.
        name: 'a key inside a column definition below a psql line with non-ASCII text',
        sql: String.raw`\echo '${'Создание таблиц, ограничений, индексов и прав доступа для приложения'}'
CREATE TABLE app.items (
    id bigint PRIMARY KEY,
    name text NOT NULL
);
`,
        findings: [{ rule: 'table-layout', line: 3 }],
    },
] as const;
export const TABLE_PASSES = [
    {
        // The domain app.unique is the type of its column, which holds no UNIQUE constraint.
        name: 'a table with its columns, timestamps, and constraints in order',
        sql: `CREATE TABLE app.orders (
    id bigint NOT NULL,
    item_id bigint NOT NULL,
    code app.unique NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT orders_pkey PRIMARY KEY (id),
    CONSTRAINT orders_code_key UNIQUE (code),
    CONSTRAINT orders_item_id_fkey FOREIGN KEY (item_id)
    REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT orders_code_check CHECK (code <> '')
);
`,
    },
    {
        // table-layout covers CREATE TABLE, so the REFERENCES of an ALTER TABLE stays on its line.
        name: 'an ALTER TABLE that adds a foreign key with both actions',
        sql: 'ALTER TABLE app.orders ADD CONSTRAINT orders_item_id_fkey FOREIGN KEY (item_id) REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE CASCADE;\n',
    },
] as const;
export const TABLE_REFERENCE_CASES = [
    {
        name: 'a foreign key whose REFERENCES follows its columns on one line',
        sql: `CREATE TABLE app.orders (
    id bigint NOT NULL,
    item_id bigint NOT NULL,
    CONSTRAINT orders_pkey PRIMARY KEY (id),
    CONSTRAINT orders_item_id_fkey FOREIGN KEY (item_id) REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE RESTRICT
);
`,
        rules: ['table-layout'],
        fixed: `CREATE TABLE app.orders (
    id bigint NOT NULL,
    item_id bigint NOT NULL,
    CONSTRAINT orders_pkey PRIMARY KEY (id),
    CONSTRAINT orders_item_id_fkey FOREIGN KEY (item_id)
    REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE RESTRICT
);
`,
    },
    {
        name: 'a foreign key without a name whose REFERENCES stands one step deeper',
        sql: `CREATE TABLE app.orders (
    item_id bigint NOT NULL,
    FOREIGN KEY (item_id)
        REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE CASCADE
);
`,
        rules: ['table-layout'],
        fixed: `CREATE TABLE app.orders (
    item_id bigint NOT NULL,
    FOREIGN KEY (item_id)
    REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE CASCADE
);
`,
    },
    {
        // The constraint starts below the comment that ends the line above it, so REFERENCES takes the indent of its line.
        name: 'a foreign key below a comment at the end of a line',
        sql: `CREATE TABLE app.orders (item_id bigint NOT NULL, -- The item.
    CONSTRAINT orders_item_id_fkey FOREIGN KEY (item_id) REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE CASCADE
);
`,
        rules: ['table-layout'],
        fixed: `CREATE TABLE app.orders (item_id bigint NOT NULL, -- The item.
    CONSTRAINT orders_item_id_fkey FOREIGN KEY (item_id)
    REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE CASCADE
);
`,
    },
    {
        // The fix keeps the CRLF line ends of the file.
        name: 'a foreign key on one line of a file with CRLF line ends',
        sql: `CREATE TABLE app.orders (
    item_id bigint NOT NULL,
    CONSTRAINT orders_item_id_fkey FOREIGN KEY (item_id) REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE CASCADE
);
`.replaceAll('\n', '\r\n'),
        rules: ['table-layout'],
        fixed: `CREATE TABLE app.orders (
    item_id bigint NOT NULL,
    CONSTRAINT orders_item_id_fkey FOREIGN KEY (item_id)
    REFERENCES app.items (id) ON UPDATE CASCADE ON DELETE CASCADE
);
`.replaceAll('\n', '\r\n'),
    },
] as const;
