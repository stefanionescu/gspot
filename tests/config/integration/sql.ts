import { SANDBOX_PACKAGES } from '#tests/config/setup/sandboxes.ts';

// drizzle
export const DRIZZLE_COLUMN_FILES = {
    'src/schema.ts': `import { integer, pgTable, text } from 'drizzle-orm/pg-core';

export const orders = pgTable('orders', { id: integer().primaryKey(), note: text() });
`,
} as const;
export const DRIZZLE_META_FILES = ['drizzle/meta/0001_snapshot.json', 'drizzle/meta/_journal.json'] as const;
export const DRIZZLE_MIGRATION_FILE = /^drizzle\/0001_\w+\.sql$/u;
export const DRIZZLE_PROJECT_FILES = {
    'drizzle.config.ts': `import { defineConfig } from 'drizzle-kit';

export default defineConfig({ dialect: 'postgresql', schema: './src/schema.ts' });
`,
    'package.json': `${JSON.stringify({ private: true, devDependencies: { 'drizzle-kit': SANDBOX_PACKAGES['drizzle-kit'], 'drizzle-orm': SANDBOX_PACKAGES['drizzle-orm'] } })}\n`,
    'src/schema.ts': `import { integer, pgTable } from 'drizzle-orm/pg-core';

export const orders = pgTable('orders', { id: integer().primaryKey() });
`,
} as const;

// expressions
// The condition of line 10 holds a keyword and a literal in lower case. The rest of the body is clean: two arguments of
// one RAISE, an assignment, and a NOT before a bracket.
export const BODY_EXPRESSIONS_SQL = `CREATE FUNCTION app.walk(p_id UUID)
RETURNS INTEGER
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_count INTEGER := 0;
BEGIN
    IF p_id is null THEN
        RETURN v_count;
    END IF;
    RAISE NOTICE '% %', lower(p_id::TEXT), upper(p_id::TEXT);
    v_count := v_count + 1;
    IF NOT (v_count > 0 OR p_id IS NULL) THEN
        RETURN 0;
    END IF;
    RETURN v_count;
END
$$;
`;
export const BODY_EXPRESSION_FINDINGS = [
    { file: 'walk.sql', line: 10, rule: 'CP01' },
    { file: 'walk.sql', line: 10, rule: 'CP04' },
] as const;

// function bodies
export const BODY_JOIN_FINDINGS = [{ line: 5, rule: 'AM05' }] as const;
export const BODY_JOIN_SOURCE = `CREATE FUNCTION app.owner_items(p_name TEXT) RETURNS SETOF UUID LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY select i.id
        FROM app.items AS i
        JOIN app.owners AS o ON i.owner_id = o.id
        WHERE o.name = p_name;
END $$;
`;
export const BODY_QUERY_FINDINGS = [{ line: 3, column: 18, rule: 'CP01', fixable: false }] as const;
export const BODY_QUERY_SOURCE = `CREATE FUNCTION app.owner_items(p_name TEXT) RETURNS SETOF UUID LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY select i.id
        FROM app.items AS i
        INNER JOIN app.owners AS o ON i.owner_id = o.id
        WHERE o.name = p_name;
END $$;
`;

// misreads
export const CORRELATED_LATERAL_SQL = `SELECT
    o.id,
    l.n
FROM app.orders AS o
LEFT JOIN LATERAL (
    WITH picks AS (
        SELECT k.n
        FROM app.pick(o.id) AS k
    )

    SELECT picks.n
    FROM picks
) AS l ON TRUE;
`;
export const FILLING_QUERIES_SQL = `CREATE FUNCTION app.load(p_now TIMESTAMPTZ)
RETURNS TABLE (a TIMESTAMPTZ, b TIMESTAMPTZ)
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_config app.config;
    v_count INTEGER;
    v_max INTEGER;
BEGIN
    SELECT c.*
    INTO v_config
    FROM app.config AS c;
    SELECT
        count(*),
        max(x.n)
    INTO v_count, v_max
    FROM app.items AS x;
    RETURN QUERY SELECT
        p_now,
        p_now;
END
$$;
`;
export const INTO_GAP_SQL = `CREATE FUNCTION app.find(p_id UUID)
RETURNS UUID
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_id UUID;
BEGIN
    SELECT x.id INTO v_id FROM app.items AS x WHERE x.id = p_id;
    RETURN v_id;
END
$$;
`;
export const KEYWORD_CALLS_SQL = `SELECT t.id
FROM app.items AS t
WHERE
    t.id = ANY (ARRAY[1, 2])
    AND EXISTS (
        SELECT 1
        FROM app.items AS u
        WHERE u.id = t.id
    );
`;
export const ROWS_FROM_SQL = `SELECT
    o.id,
    r.variant_id,
    r.n
FROM app.orders AS o
LEFT JOIN ROWS FROM (jsonb_to_recordset(o.variants) AS (variant_id UUID)) WITH ORDINALITY AS r (variant_id, n) ON TRUE;
`;
export const SPECIAL_NAMES_SQL = `CREATE FUNCTION app.touch()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
    UPDATE app.items SET seen = TRUE WHERE id = NEW.id AND kind = TG_TABLE_NAME;
    UPDATE app.items SET seen = FALSE WHERE id = old.id;
    RETURN NEW;
END
$$;

CREATE TRIGGER trg_items_touch
AFTER UPDATE ON app.items
FOR EACH ROW
WHEN (OLD.id IS DISTINCT FROM new.id)
EXECUTE FUNCTION app.touch();
`;

// postgres
export const PROTECTED_SQL = `CREATE FUNCTION app.find_ids(p_id INT, p_ids INT[]) RETURNS INT LANGUAGE sql
RETURN (
    SELECT t.id
    FROM app.things AS t
    WHERE t.id = p_id AND t.id = ANY ($2) AND EXISTS (SELECT 1)
);

SELECT a.id
FROM app.areas AS a
WHERE a.box OPERATOR (extensions.&&) a.bounds;

SELECT a.id
FROM app.areas AS a
WHERE a.box OPERATOR (extensions.@>) a.bounds AND a.bounds OPERATOR (extensions.<@) a.box;
`;
export const REFERENCE_SQL = `CREATE FUNCTION app.find_id("Key" INT) RETURNS INT LANGUAGE sql
BEGIN ATOMIC
    SELECT t.id FROM app.things AS t INNER JOIN app.users AS u ON t.id = u.id WHERE u.id = "Key" AND t.id = p_missing;
END;
`;

// sqlfluff
export const SQL_FUNCTION_SOURCE = `CREATE FUNCTION get_user_name() RETURNS TEXT AS $$ SELECT 'Alex'; $$ LANGUAGE sql;
SELECT get_user_name();
`;
export const SQL_SANDBOX = {
    configurations: ['sql'],
    files: {},
} as const;
export const SQLFLUFF_DIALECT_SETTINGS = {
    tables: `[sql]
dialect = "postgres"
[[scope]]
path = "warehouse"
[scope.sql]
dialect = "duckdb"
[[scope]]
path = "warehouse/child"
`,
} as const;
export const SQLFLUFF_STYLE_SAMPLES = [
    {
        check: 'sql/sqlfluff',
        files: {
            'orders.sql': `SELECT
    status,
    count(*) AS total
FROM orders
GROUP BY 1
ORDER BY 1;
`,
        },
        expected: { file: 'orders.sql', line: 5, rule: 'AM06' },
        findings: [
            { file: 'orders.sql', line: 5, rule: 'AM06' },
            { file: 'orders.sql', line: 6, rule: 'AM06' },
        ],
        corrected: {
            files: {
                'orders.sql': `SELECT
    status,
    count(*) AS total
FROM orders
GROUP BY status
ORDER BY status;
`,
            },
        },
    },
    {
        check: 'sql/sqlfluff',
        files: {
            'orders.sql': `SELECT id
FROM orders
WHERE status != 'done';
`,
        },
        expected: { file: 'orders.sql', line: 3, rule: 'CV01' },
        corrected: {
            files: {
                'orders.sql': `SELECT id
FROM orders
WHERE status <> 'done';
`,
            },
        },
    },
    {
        check: 'sql/sqlfluff',
        apply: true,
        settings: '[sql]\ndialect = "postgres"\n',
        files: { 'orders.sql': 'SELECT cast(id AS TEXT) AS id_text\nFROM orders;\n' },
        expected: { file: 'orders.sql', line: 1, rule: 'CV11' },
        corrected: { files: { 'orders.sql': 'SELECT id::TEXT AS id_text\nFROM orders;\n' } },
    },
] as const;
export const WILDCARD_SELECT_SQL = 'SELECT * FROM orders;\n';

// supabase
export const SUPABASE_CASES = [
    {
        check: 'supabase/deno-lint',
        files: {
            'supabase/functions/greet/index.ts': 'var greeting = "hello";\nDeno.serve(() => new Response(greeting));\n',
        },
        expected: { file: 'supabase/functions/greet/index.ts', rule: 'no-var', line: 1 },
        corrected: {
            files: {
                'supabase/functions/greet/index.ts':
                    'const greeting = "hello";\nDeno.serve(() => new Response(greeting));\n',
            },
        },
    },
    {
        check: 'supabase/deno-check',
        files: {
            'supabase/functions/greet/index.ts':
                'const count: number = "one";\nDeno.serve(() => new Response(String(count)));\n',
        },
        expected: { file: 'supabase/functions/greet/index.ts', rule: 'type-error', line: 1 },
        corrected: {
            files: {
                'supabase/functions/greet/index.ts':
                    'const count: number = 1;\nDeno.serve(() => new Response(String(count)));\n',
            },
        },
    },
] as const;
export const SUPABASE_SANDBOX = {
    install: false,
    configurations: ['supabase'],

    without: ['typescript'],
    files: {
        'supabase/config.toml': `project_id = "example"

[functions.greet]
verify_jwt = true
`,
        'supabase/functions/greet/index.ts': 'Deno.serve(() => new Response("hello"));\n',
    },
} as const;
