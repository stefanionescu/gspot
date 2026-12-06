export const CHECK_CONSTRAINT_CASES = [
    {
        // The parse tree keeps the offsets of an IN list, which the guard leaves out.
        name: 'a short CHECK whose IN list moves',
        sql: `CREATE TABLE app.items (
    kind text,
    CONSTRAINT items_kind_check CHECK (
        kind IN ('a', 'b')
    )
);
`,
        rules: ['check-layout'],
        fixed: `CREATE TABLE app.items (
    kind text,
    CONSTRAINT items_kind_check CHECK (kind IN ('a', 'b'))
);
`,
    },
    {
        name: 'a short CHECK across lines',
        sql: `CREATE TABLE app.items (
    price numeric,
    CONSTRAINT items_price_check CHECK (
        price > 0
        AND price < 1000
    )
);
`,
        rules: ['check-layout'],
        fixed: `CREATE TABLE app.items (
    price numeric,
    CONSTRAINT items_price_check CHECK (price > 0 AND price < 1000)
);
`,
    },
    {
        name: 'a long CHECK on one line',
        sql: "ALTER TABLE app.items ADD CONSTRAINT items_name_check CHECK (length(name) > 0 AND length(name) < 200 OR name = 'none');\n",
        rules: ['check-layout'],
        fixed: `ALTER TABLE app.items ADD CONSTRAINT items_name_check CHECK (
    length(name) > 0
    AND length(name) < 200
    OR name = 'none'
);
`,
    },
    {
        name: 'a long CHECK whose BETWEEN keeps its AND',
        sql: `CREATE TABLE app.items (
    price numeric,
    count integer,
    CONSTRAINT items_check CHECK (price BETWEEN 0 AND 1000 AND count BETWEEN 1 AND 100)
);
`,
        rules: ['check-layout'],
        fixed: `CREATE TABLE app.items (
    price numeric,
    count integer,
    CONSTRAINT items_check CHECK (
        price BETWEEN 0 AND 1000
        AND count BETWEEN 1 AND 100
    )
);
`,
    },
    {
        // SQLFluff breaks a line past the width, so a condition that does not fit keeps its own lines.
        name: 'a long CHECK with a condition past the width',
        sql: `CREATE TABLE app.items (
    kind text,
    note text,
    CONSTRAINT items_check CHECK (kind IS NOT NULL AND (
        note IS NULL
        OR (char_length(note) BETWEEN 1 AND 1000 AND note !~ '[0-9]{4,}')
    ))
);
`,
        rules: ['check-layout'],
        fixed: `CREATE TABLE app.items (
    kind text,
    note text,
    CONSTRAINT items_check CHECK (
        kind IS NOT NULL
        AND (
            note IS NULL
            OR (char_length(note) BETWEEN 1 AND 1000 AND note !~ '[0-9]{4,}')
        )
    )
);
`,
    },
    {
        name: 'a long CHECK whose nested CASE holds AND and OR',
        sql: `CREATE TABLE app.items (
    price numeric,
    CONSTRAINT items_check CHECK (CASE WHEN sale THEN CASE WHEN free THEN price = 0 END OR price < 10 END AND price IS NOT NULL)
);
`,
        rules: ['check-layout'],
        fixed: `CREATE TABLE app.items (
    price numeric,
    CONSTRAINT items_check CHECK (
        CASE WHEN sale THEN CASE WHEN free THEN price = 0 END OR price < 10 END
        AND price IS NOT NULL
    )
);
`,
    },
    {
        name: 'a long CHECK with a CASE between BETWEEN and its AND',
        sql: `CREATE TABLE app.items (
    price numeric,
    CONSTRAINT items_check CHECK (price BETWEEN CASE WHEN sale THEN 0 ELSE 1 END AND 100 AND price IS NOT NULL)
);
`,
        rules: ['check-layout'],
        fixed: `CREATE TABLE app.items (
    price numeric,
    CONSTRAINT items_check CHECK (
        price BETWEEN CASE WHEN sale THEN 0 ELSE 1 END AND 100
        AND price IS NOT NULL
    )
);
`,
    },
    {
        name: 'a CHECK with one long condition',
        sql: "CREATE DOMAIN app.code AS text CHECK (VALUE ~ '^[A-Z]{3}-[0-9]{4}-[A-Z]{2}-[0-9]{6}-[A-Z0-9]{8}$');\n",
        rules: ['check-layout'],
        fixed: `CREATE DOMAIN app.code AS text CHECK (
    VALUE ~ '^[A-Z]{3}-[0-9]{4}-[A-Z]{2}-[0-9]{6}-[A-Z0-9]{8}$'
);
`,
    },
] as const;
export const CHECK_CONSTRAINT_PASSES = [
    {
        name: 'a short CHECK in a table that holds a comment',
        sql: `CREATE TABLE app.items (
    -- The price in cents.
    price integer,
    CONSTRAINT items_price_check CHECK (price > 0)
);
`,
    },
    {
        name: 'a CHECK that holds a comment',
        sql: `CREATE TABLE app.items (
    price integer,
    CONSTRAINT items_price_check CHECK (
        price > 0 -- Free items have no row.
    )
);
`,
    },
] as const;
