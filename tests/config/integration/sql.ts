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
const CORRELATED_LATERAL_SQL = `SELECT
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
const FILLING_QUERIES_SQL = `CREATE FUNCTION app.load(p_now TIMESTAMPTZ)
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
const INTO_GAP_SQL = `CREATE FUNCTION app.find(p_id UUID)
RETURNS UUID
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    "编号" UUID;
BEGIN
    SELECT x.id INTO "编号" FROM app.items AS x WHERE x.id = p_id;
    RETURN "编号";
END
$$;
`;
const KEYWORD_CALLS_SQL = `SELECT t.id
FROM app.items AS t
WHERE
    t.id = ANY (ARRAY[1, 2])
    AND EXISTS (
        SELECT 1
        FROM app.items AS u
        WHERE u.id = t.id
    );
`;
const ROWS_FROM_SQL = `SELECT
    o.id,
    r.variant_id,
    r.n
FROM app.orders AS o
LEFT JOIN ROWS FROM (jsonb_to_recordset(o.variants) AS (variant_id UUID)) WITH ORDINALITY AS r (variant_id, n) ON TRUE;
`;
const SPECIAL_NAMES_SQL = `CREATE FUNCTION app.touch()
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

export const BODY_CONTROLS = [
    {
        name: 'extra space after a multibyte INTO target',
        source: INTO_GAP_SQL.replace('WHERE x.id', 'WHERE  x.id'),
        rules: ['LT01'],
        expected: [['check.sql', 10, 52, 'LT01']],
    },
    {
        name: 'wildcard and unnamed or duplicate columns outside positional assignments',
        source: `${FILLING_QUERIES_SQL}SELECT * FROM app.things;
SELECT id + 1, id + 2 FROM app.things;
SELECT id, id FROM app.things;
`,
        rules: ['AM04', 'AL03', 'AL08'],
        expected: [
            ['check.sql', 25, 8, 'AM04'],
            ['check.sql', 26, 8, 'AL03'],
            ['check.sql', 26, 16, 'AL03'],
            ['check.sql', 27, 12, 'AL08'],
        ],
    },
    {
        name: 'a mixed-case column beside the trigger names',
        source: SPECIAL_NAMES_SQL.replace('WHERE id = NEW', 'WHERE ItemId = NEW'),
        rules: ['CP02'],
        expected: [['check.sql', 7, 44, 'CP02']],
    },
] as const;

// sqlfluff controls
export const SQLFLUFF_CONTROLS = [
    {
        name: 'ANY and EXISTS as keywords',
        path: 'keywords.sql',
        source: KEYWORD_CALLS_SQL,
        level: 'basic',
        control: 'select 1;\n',
        rule: 'CP01',
    },
    {
        name: 'a correlated LATERAL subquery with a nested CTE',
        path: 'lateral.sql',
        source: CORRELATED_LATERAL_SQL,
        level: 'all',
        control: `SELECT x.id
FROM app.users AS x
INNER JOIN (SELECT id FROM app.items) AS y ON x.id = y.id;
`,
        rule: 'ST05',
    },
    { name: 'ROWS FROM', path: 'rows.sql', source: ROWS_FROM_SQL, level: 'all', control: 'select 1;\n', rule: 'CP01' },
] as const;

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
