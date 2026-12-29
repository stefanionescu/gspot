// Lines 7 to 10 fill variables or the function result. Column 20 of line 9 sits inside a nested query.
export const POSITIONAL_QUERIES_FUNCTION = `CREATE FUNCTION app.load(p_now timestamptz) RETURNS TABLE (a timestamptz, b timestamptz) LANGUAGE plpgsql AS $$
DECLARE
    v_config app.config;
    v_count integer;
    v_max integer;
BEGIN
    SELECT c.* INTO v_config FROM app.config AS c;
    SELECT count(*), max(x.n) INTO v_count, v_max FROM app.items AS x;
    SELECT (SELECT max(y.n) + 1 FROM app.items AS y) INTO v_max;
    RETURN QUERY SELECT p_now, p_now;
END $$;
`;
// The INTO target in the middle of the query leaves a gap in the copy, at column 16.
export const INTO_GAP_FUNCTION = `CREATE FUNCTION app.find(p_id uuid) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE
    v_id uuid;
BEGIN
    SELECT x.id INTO v_id FROM app.items AS x WHERE x.id = p_id;
    RETURN v_id;
END $$;
`;
// At level basic, with RF04 ignored: the ignored rule, the rules that only level all runs, then the rules that a body
// skips.
export const BODY_EXCLUDED_RULES = 'RF04,AM05,AM09,CV11,ST05,ST07,ST09,LT02,LT12,LT13,LT15';
export const BODY_LINT_COPY_LINE = '    update app.items set seen = true where id = NEW.id;';
export const BODY_LINT_FUNCTION = `CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    update app.items set seen = true where id = NEW.id;
    RETURN NEW;
END $$;
`;
export const BODY_RULES_SETTINGS = `[sql]
dialect = "postgres"

[[ignore]]
check = "sql/sqlfluff"
rule = "RF04"
reason = "The tables name their columns after keywords."
`;
const ROWS_FROM_JOIN_SQL = `SELECT
    o.id,
    r.variant_id
FROM app.orders AS o
LEFT JOIN ROWS FROM (jsonb_to_recordset(o.variants) AS (variant_id UUID)) WITH ORDINALITY AS r (variant_id, n) ON TRUE;`;
export const SQLFLUFF_CAST_SECTION =
    '[sqlfluff:rules:convention.casting_style]\npreferred_type_casting_style = shorthand\n';
// Each case holds the text that SQLFluff read and one finding on it.
export const SQLFLUFF_MISREAD_CASES = [
    {
        name: 'no LT01 at the space between ANY and its bracket',
        text: 'WHERE t.id = ANY (p_ids)',
        finding: { rule: 'LT01', line: 1, column: 17 },
        kept: false,
    },
    {
        name: 'no LT06 at the space between EXISTS and its bracket',
        text: 'SELECT EXISTS (SELECT 1)',
        finding: { rule: 'LT06', line: 1, column: 14 },
        kept: false,
    },
    {
        name: 'LT06 at the space between a function and its bracket',
        text: 'SELECT count (x)',
        finding: { rule: 'LT06', line: 1, column: 13 },
        kept: true,
    },
    {
        name: 'LT01 away from a keyword bracket',
        text: 'WHERE t.id = ANY (p_ids)',
        finding: { rule: 'LT01', line: 1, column: 1 },
        kept: true,
    },
    {
        name: 'no ST05 on a LATERAL subquery that reads the row before it through a nested CTE',
        text: `SELECT o.id, l.n
FROM app.orders AS o
LEFT JOIN LATERAL (
    WITH x AS (SELECT k.n FROM app.pick(o.id) AS k)
    SELECT x.n FROM x
) AS l ON TRUE;`,
        finding: { rule: 'ST05', line: 3, column: 11 },
        kept: false,
    },
    {
        name: 'ST05 on a LATERAL subquery that reads only a parameter',
        text: `SELECT o.id, l.n
FROM app.orders AS o
LEFT JOIN LATERAL (SELECT i.n FROM app.items AS i WHERE i.id = p_id) AS l ON TRUE;`,
        finding: { rule: 'ST05', line: 3, column: 11 },
        kept: true,
    },
    {
        name: 'no CP02 on the ROWS of a ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'CP02', line: 5, column: 11 },
        kept: false,
    },
    {
        name: 'no AM08 on a join of ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'AM08', line: 5, column: 1 },
        kept: false,
    },
    {
        name: 'no RF01 on a reference to the alias of a ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'RF01', line: 3, column: 5 },
        kept: false,
    },
    {
        name: 'RF01 on a reference to another table of a statement with ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'RF01', line: 2, column: 5 },
        kept: true,
    },
    {
        name: 'CP02 on a line without the ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'CP02', line: 4, column: 6 },
        kept: true,
    },
    {
        name: 'CP02 on another name of the line of a ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'CP02', line: 5, column: 22 },
        kept: true,
    },
    {
        name: 'no PRS inside a ROWS FROM',
        text: ROWS_FROM_JOIN_SQL,
        finding: { rule: 'PRS', line: 5, column: 16 },
        kept: false,
    },
    {
        name: 'no LT06 at the space between NOT and its bracket',
        text: 'SELECT NOT (a.x OR a.y)',
        finding: { rule: 'LT06', line: 1, column: 11 },
        kept: false,
    },
    {
        name: 'no ST05 on a LATERAL subquery that reads an alias written without AS',
        text: `SELECT o.id, l.n
FROM app.orders o
LEFT JOIN LATERAL (SELECT i.n FROM app.items AS i WHERE i.id = o.id) AS l ON TRUE;`,
        finding: { rule: 'ST05', line: 3, column: 11 },
        kept: false,
    },
    {
        name: 'no ST05 on a LATERAL subquery that reads a table by its name',
        text: `SELECT orders.id, l.n
FROM app.orders
LEFT JOIN LATERAL (SELECT i.n FROM app.items AS i WHERE i.id = orders.id) AS l ON TRUE;`,
        finding: { rule: 'ST05', line: 3, column: 11 },
        kept: false,
    },
    {
        name: 'no AL03 in a branch after UNION ALL, inside a CTE',
        text: `WITH c AS (
    SELECT v.id, sum(v.n) AS n FROM app.v AS v GROUP BY v.id
    UNION ALL
    SELECT NULL, 1
)
SELECT c.id FROM c;`,
        finding: { rule: 'AL03', line: 4, column: 12 },
        kept: false,
    },
    {
        name: 'AL03 in the first branch of a UNION',
        text: `SELECT sum(v.n) FROM app.v AS v
UNION ALL
SELECT 1;`,
        finding: { rule: 'AL03', line: 1, column: 8 },
        kept: true,
    },
    {
        name: 'no AL08 in the SELECT of an INSERT',
        text: 'INSERT INTO app.items (id, a, b)\nSELECT n.id, n.position, x.position FROM app.n AS n INNER JOIN app.x AS x ON n.id = x.id;',
        finding: { rule: 'AL08', line: 2, column: 28 },
        kept: false,
    },
    {
        name: 'AL03 in a subquery of the SELECT of an INSERT',
        text: 'INSERT INTO app.items (id)\nSELECT t.id FROM (SELECT max(n.id) FROM app.n AS n) AS t;',
        finding: { rule: 'AL03', line: 2, column: 26 },
        kept: true,
    },
    {
        name: 'no AL03 in the SELECT of an INSERT inside a CTE',
        text: `WITH inserted AS (
    INSERT INTO app.items (id, n)
    SELECT x.id, count(*) FROM app.x AS x GROUP BY x.id
    RETURNING id
)
SELECT i.id FROM inserted AS i;`,
        finding: { rule: 'AL03', line: 3, column: 18 },
        kept: false,
    },
    {
        name: 'no AL03 on a column that ends with an alias',
        text: `SELECT
    g.id,
    lead(g.head) OVER (ORDER BY g.n) IS DISTINCT FROM g.head AS is_end
FROM app.g AS g;`,
        finding: { rule: 'AL03', line: 3, column: 5 },
        kept: false,
    },
    {
        name: 'AL03 on a column without an alias, before one that has an alias',
        text: `SELECT
    count(*),
    g.id AS id
FROM app.g AS g;`,
        finding: { rule: 'AL03', line: 2, column: 5 },
        kept: true,
    },
    {
        name: 'no LT06 at the space between DISTINCT and its bracket',
        text: 'SELECT count(DISTINCT (a.x, a.y)) FROM app.a AS a',
        finding: { rule: 'LT06', line: 1, column: 22 },
        kept: false,
    },
    {
        name: 'no CP05 on a type behind a schema',
        text: 'SELECT NULL::accounts.cards',
        finding: { rule: 'CP05', line: 1, column: 23 },
        kept: false,
    },
    {
        name: 'CP05 on a built-in type',
        text: 'SELECT NULL::integer',
        finding: { rule: 'CP05', line: 1, column: 14 },
        kept: true,
    },
    {
        name: 'ST05 on a subquery that is not LATERAL',
        text: `SELECT o.id, c.n
FROM app.orders AS o
CROSS JOIN (SELECT 1 AS n) AS c;`,
        finding: { rule: 'ST05', line: 3, column: 12 },
        kept: true,
    },
] as const;
export const SQLFLUFF_OFFSETS = {
    source: `SELECT id FROM (SELECT id FROM app.things OFFSET 0) AS t LIMIT 1 OFFSET 0;
SELECT id FROM (SELECT id FROM app.things LIMIT 1 OFFSET 0) AS t OFFSET (0);
SELECT id FROM app.things OFFSET $1;
SELECT id FROM app.things OFFSET 0 FETCH FIRST 1 ROW ONLY;
`,
    planning: [
        [1, 43],
        [2, 66],
    ],
    reported: [
        [1, 58],
        [1, 66],
        [2, 43],
        [2, 51],
        [3, 27],
        [4, 27],
    ],
} as const;
export const SQLFLUFF_PARAMETERS = {
    source: `CREATE FUNCTION app.lookup(a INT, p_id INT, "Key" INT) RETURNS INT LANGUAGE sql
BEGIN ATOMIC
    SELECT a, p_id, "Key", t.a, t.p_id, t."Key", key, missing FROM app.things AS t;
END;
SELECT a, p_id, "Key" FROM app.things;
`,
    positions: [
        { line: 3, columns: [12, 15, 21], keep: false },
        { line: 3, columns: [30, 35, 43, 50, 55], keep: true },
        { line: 5, columns: [8, 11, 17], keep: true },
    ],
} as const;
export const SQLFLUFF_STYLE_SECTIONS = `[sqlfluff:rules:convention.not_equal]
preferred_not_equal_style = ansi

[sqlfluff:rules:ambiguous.column_references]
group_by_and_order_by_style = explicit
`;
export const SQL_MIGRATION = 'migrations/1_touch.sql';
