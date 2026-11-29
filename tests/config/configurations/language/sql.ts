// keywords check
export const KEYWORD_CASES = [
    {
        name: 'the PL/pgSQL keywords, types, and names of a body, which SQLFluff does not read',
        sql: `CREATE FUNCTION app.probe(p_id UUID) RETURNS SETOF UUID LANGUAGE plpgsql AS $$
declare
    v_id uuid;
    r record;
begin
    select x.id into v_id from app.items as x where x.id = p_id;
    if v_id is null then
        raise exception 'missing %', p_id;
    end if;
    perform app.touch(v_id);
    return query select z.id from app.items as z where z.id = any(array (select 1)) and not(Found);
end
$$;
`,
        rules: { 'keyword-case': 16, 'type-case': 2, 'keyword-bracket': 3, 'special-name': 1 },
        fixed: `CREATE FUNCTION app.probe(p_id UUID) RETURNS SETOF UUID LANGUAGE plpgsql AS $$
DECLARE
    v_id UUID;
    r RECORD;
BEGIN
    select x.id INTO v_id from app.items as x where x.id = p_id;
    IF v_id is null THEN
        RAISE EXCEPTION 'missing %', p_id;
    END IF;
    PERFORM app.touch(v_id);
    RETURN QUERY select z.id from app.items as z where z.id = ANY (ARRAY(select 1)) and NOT (FOUND);
END
$$;
`,
    },
    {
        name: 'keyword calls and PL/pgSQL names outside a body',
        sql: 'SELECT t.a FROM app.t AS t WHERE t.x = ANY(t.y) AND exists (SELECT 1) AND Old.id = New.id;\n',
        rules: { 'keyword-case': 1, 'keyword-bracket': 1, 'special-name': 2 },
        fixed: 'SELECT t.a FROM app.t AS t WHERE t.x = ANY (t.y) AND EXISTS (SELECT 1) AND OLD.id = NEW.id;\n',
    },
] as const;
export const KEYWORD_PASSES = [
    {
        name: 'a variable and a field with the name of a keyword, and words inside strings and comments',
        sql: `CREATE FUNCTION app.note(p_id UUID) RETURNS TEXT LANGUAGE plpgsql AS $$
DECLARE
    message TEXT;
    v_row app.items;
BEGIN
    -- begin with the type of the row
    message := v_row.type;
    RAISE NOTICE 'if then end %', message;
    RETURN message;
END
$$;
`,
    },
    { name: 'names in either case', sql: 'SELECT NEW.id, new.id, TG_OP, tg_op, ARRAY(SELECT 1), ARRAY[1];\n' },
] as const;
// Line 5 holds two arguments, which the copy joins behind one SELECT. The loop of line 6 fills a generic record, which
// reads the columns of its query by name.
export const BODY_EXPRESSIONS_FUNCTION = `CREATE FUNCTION app.walk(p_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
    r record;
BEGIN
    RAISE NOTICE '% %', lower(p_id::text), upper(p_id::text);
    FOR r IN SELECT count(*) FROM app.items AS i LOOP
        IF r.count IS NULL THEN
            RETURN;
        END IF;
    END LOOP;
END $$;
`;
export const BODY_EXPRESSIONS_COPY = [
    '',
    '',
    '',
    '',
    '                 SELECT lower(p_id::text), upper(p_id::text);',
    '             SELECT count(*) FROM app.items AS i;',
    '    SELECT r.count IS NULL;',
    '',
    '',
    '',
    '',
    '',
].join('\n');

// sqlfluff check
// Lines 7 to 10 fill variables or the function result. Column 20 of line 9 sits inside a nested query.
export const FILLING_QUERIES_FUNCTION = `CREATE FUNCTION app.load(p_now timestamptz) RETURNS TABLE (a timestamptz, b timestamptz) LANGUAGE plpgsql AS $$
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
export const BODY_LINT_COPY_LINE = '    update app.items set seen = true where id = NEW.id;';
export const BODY_LINT_FUNCTION = `CREATE FUNCTION app.touch() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    update app.items set seen = true where id = NEW.id;
    RETURN NEW;
END $$;
`;
const ROWS_FROM_JOIN_SQL = `SELECT
    o.id,
    r.variant_id
FROM app.orders AS o
LEFT JOIN ROWS FROM (jsonb_to_recordset(o.variants) AS (variant_id UUID)) WITH ORDINALITY AS r (variant_id, n) ON TRUE;`;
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
        text: 'SELECT o.id, l.n\nFROM app.orders AS o\nLEFT JOIN LATERAL (\n    WITH x AS (SELECT k.n FROM app.pick(o.id) AS k)\n    SELECT x.n FROM x\n) AS l ON TRUE;',
        finding: { rule: 'ST05', line: 3, column: 11 },
        kept: false,
    },
    {
        name: 'ST05 on a LATERAL subquery that reads only a parameter',
        text: 'SELECT o.id, l.n\nFROM app.orders AS o\nLEFT JOIN LATERAL (SELECT i.n FROM app.items AS i WHERE i.id = p_id) AS l ON TRUE;',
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
        text: 'SELECT o.id, l.n\nFROM app.orders o\nLEFT JOIN LATERAL (SELECT i.n FROM app.items AS i WHERE i.id = o.id) AS l ON TRUE;',
        finding: { rule: 'ST05', line: 3, column: 11 },
        kept: false,
    },
    {
        name: 'no ST05 on a LATERAL subquery that reads a table by its name',
        text: 'SELECT orders.id, l.n\nFROM app.orders\nLEFT JOIN LATERAL (SELECT i.n FROM app.items AS i WHERE i.id = orders.id) AS l ON TRUE;',
        finding: { rule: 'ST05', line: 3, column: 11 },
        kept: false,
    },
    {
        name: 'no AL03 in a branch after UNION ALL, inside a CTE',
        text: 'WITH c AS (\n    SELECT v.id, sum(v.n) AS n FROM app.v AS v GROUP BY v.id\n    UNION ALL\n    SELECT NULL, 1\n)\nSELECT c.id FROM c;',
        finding: { rule: 'AL03', line: 4, column: 12 },
        kept: false,
    },
    {
        name: 'AL03 in the first branch of a UNION',
        text: 'SELECT sum(v.n) FROM app.v AS v\nUNION ALL\nSELECT 1;',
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
        text: 'WITH inserted AS (\n    INSERT INTO app.items (id, n)\n    SELECT x.id, count(*) FROM app.x AS x GROUP BY x.id\n    RETURNING id\n)\nSELECT i.id FROM inserted AS i;',
        finding: { rule: 'AL03', line: 3, column: 18 },
        kept: false,
    },
    {
        name: 'no AL03 on a column that ends with an alias',
        text: 'SELECT\n    g.id,\n    lead(g.head) OVER (ORDER BY g.n) IS DISTINCT FROM g.head AS is_end\nFROM app.g AS g;',
        finding: { rule: 'AL03', line: 3, column: 5 },
        kept: false,
    },
    {
        name: 'AL03 on a column without an alias, before one that has an alias',
        text: 'SELECT\n    count(*),\n    g.id AS id\nFROM app.g AS g;',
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
        text: 'SELECT o.id, c.n\nFROM app.orders AS o\nCROSS JOIN (SELECT 1 AS n) AS c;',
        finding: { rule: 'ST05', line: 3, column: 12 },
        kept: true,
    },
] as const;
